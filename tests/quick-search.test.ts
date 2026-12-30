import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchTerms,quickSearchLogic,queryQuickSearch,SEARCH_MAX_LENGTH} from '../lib/quick-search.ts';
import {createClient} from '@supabase/supabase-js';

test('search matches every word independently across the allowed fields',()=>{
 assert.deepEqual(searchTerms('  Whirlpool LAVADORA 30   whirlpool '),['whirlpool','lavadora','30']);
 const logic=quickSearchLogic('30 Whirlpool','items');
 assert.match(logic,/^and\(or\(/);
 assert.ok(logic.includes('search_text.ilike."%30%"'));
 assert.ok(logic.includes('store_name.ilike."%whirlpool%"'));
 assert.ok(logic.includes('condition.ilike."%whirlpool%"'));
 assert.ok(quickSearchLogic('lavadora','models').includes('source_name.ilike'));
 assert.ok(!quickSearchLogic('lavadora','models').includes('store_name.ilike'));
 assert.equal(quickSearchLogic('  ','items'),'');
 assert.equal(searchTerms('x'.repeat(300))[0].length,SEARCH_MAX_LENGTH);
});
test('quotes and escapes filter syntax and LIKE wildcards in a user term',()=>{
 const logic=quickSearchLogic('a,)"%_\\','items');
 const quoted=JSON.stringify('%'+'a,)"%_\\'.replace(/[%_*\\]/g,'\\$&')+'%');
 assert.ok(logic.includes('search_text.ilike.'+quoted));
 assert.ok(logic.includes('category.ilike.'+quoted));
 assert.equal(logic.split(quoted).length-1,6);
});
test('Supabase query preserves existing branch/inventory constraints and pagination',async()=>{
 let requested: URL|undefined;
 const sb=createClient('https://test-usa.supabase.co','fake-anon-key',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async (input)=>{requested=new URL(String(input));return new Response('[]',{status:200,headers:{'content-type':'application/json'}})}}});
 const request=queryQuickSearch(sb.from('inventory_list').select('id').eq('present',true).eq('store_code','01'),'30 whirlpool','items').order('id').limit(8);
 const {error}=await request;
 assert.equal(error,null);
 assert.equal(requested!.searchParams.get('present'),'eq.true');
 assert.equal(requested!.searchParams.get('store_code'),'eq.01');
 assert.equal(requested!.searchParams.get('limit'),'8');
 assert.equal(requested!.searchParams.get('or'),'('+quickSearchLogic('30 whirlpool','items')+')');
});
