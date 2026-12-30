// Conjunctive partial-word search over existing, RLS-protected views.
// The lists of columns are fixed: input can never introduce a new filter.
export const SEARCH_DELAY=300;
export const SEARCH_MAX_LENGTH=120;
export type SearchScope='items'|'models';

const SEARCH_COLUMNS:Record<SearchScope,readonly string[]>={
 items:['search_text','category','description','store_name','serial2','condition'],
 models:['search_text','category','description','source_name']
};

export function searchTerms(text:string):string[]{
 return [...new Set(text.trim().slice(0,SEARCH_MAX_LENGTH).toLocaleLowerCase('es').split(/\s+/u).filter(Boolean))];
}

function pattern(term:string):string{
 // Escape LIKE wildcards and backslashes, then quote for PostgREST logic syntax.
 return JSON.stringify('%'+term.replace(/[%_*\\]/g,'\\$&')+'%');
}

export function quickSearchLogic(text:string,scope:SearchScope):string{
 const groups=searchTerms(text).map(term=>SEARCH_COLUMNS[scope].map(column=>column+'.ilike.'+pattern(term)).join(','));
 if(!groups.length)return '';
 if(groups.length===1)return groups[0];
 // One conjunction of disjunctions: each word must match some allowed field.
 return 'and('+groups.map(group=>'or('+group+')').join(',')+')';
}

export function queryQuickSearch<T extends {or(filters:string):T}>(query:T,text:string,scope:SearchScope):T{
 const logic=quickSearchLogic(text,scope);
 return logic?query.or(logic):query;
}
