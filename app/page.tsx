'use client';
import {useEffect,useRef,useState} from 'react';
import {Box,ChevronDown,FileUp,LayoutDashboard,LogOut,Menu,Package,ShieldAlert,Users,History,Search,Moon,Sun,PanelLeftClose,PanelLeftOpen,ArrowRight,LoaderCircle,Eye,EyeOff,X,Tag,LockKeyhole,Mail,Building2} from 'lucide-react';
import {getSupabase,checked} from '@/lib/supabase';
import {Profile} from '@/lib/types';
import {STORES} from '@/lib/dbf';
import {Dashboard} from '@/components/dashboard';
import {Inventory,ItemDetail,Filters,initialFilters} from '@/components/inventory';
import {Models} from '@/components/models';
import {Brands} from '@/components/brands';
import {Imports,Issues} from '@/components/imports';
import {UsersPanel,Audit} from '@/components/users';
import {ErrorBox,Logo,Loading} from '@/components/ui';
type Page='dashboard'|'inventory'|'models'|'brands'|'imports'|'issues'|'users'|'audit';
const GROUPS=[
 {label:'GENERAL',items:[{key:'dashboard',label:'Panel general',icon:LayoutDashboard}]},
 {label:'INVENTARIO',items:[{key:'inventory',label:'Artículos',icon:Package},{key:'models',label:'Modelos',icon:Box},{key:'brands',label:'Marcas',icon:Tag},{key:'imports',label:'Importaciones',icon:FileUp},{key:'issues',label:'Incidencias',icon:ShieldAlert}]},
 {label:'ADMINISTRACIÓN',items:[{key:'users',label:'Usuarios',icon:Users},{key:'audit',label:'Auditoría',icon:History}]}
] as const;
function initials(name:string){return name.trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('')}
export default function Home(){
 const [profile,setProfile]=useState<Profile|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[page,setPage]=useState<Page>('dashboard'),[detail,setDetail]=useState<string|null>(null),[filters,setFilters]=useState<Filters>(initialFilters),[mobile,setMobile]=useState(false),[collapsed,setCollapsed]=useState(false),[theme,setTheme]=useState<'light'|'dark'>('light'),[toast,setToast]=useState(''),[search,setSearch]=useState(''),[menu,setMenu]=useState(false),[modelBrand,setModelBrand]=useState(''),[pendingModelPhotos,setPendingModelPhotos]=useState(false);
 const searchRef=useRef<HTMLInputElement>(null);
 async function refreshProfile(){
  try{
   const sb=getSupabase();const {data:{user},error}=await sb.auth.getUser();
   if(error||!user){setProfile(null);return}
   const p=await checked(sb.from('profiles').select('*').eq('id',user.id).maybeSingle()) as Profile|null;
   if(!p?.active){await sb.auth.signOut();setProfile(null);setError('Tu usuario no tiene un perfil activo.');return}
   setError('');setProfile(p);
  }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setLoading(false)}
 }
 useEffect(()=>{void refreshProfile();setTheme(localStorage.getItem('usa2-theme')==='dark'?'dark':'light');setCollapsed(localStorage.getItem('usa2-sidebar')==='collapsed')},[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme},[theme]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{function onKey(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();searchRef.current?.focus()}if(e.key==='Escape'){setMenu(false);setMobile(false)}}window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[]);
 function navigate(p:Page){if(p==='models'){setModelBrand('');setPendingModelPhotos(false)}setPage(p);setDetail(null);setMobile(false);setMenu(false)}
 function showInventory(f:Partial<Filters>={}){setFilters({...initialFilters,...f});navigate('inventory')}
 function openItem(id:string){navigate('inventory');setDetail(id)}
 function toggleTheme(){const next=theme==='dark'?'light':'dark';setTheme(next);localStorage.setItem('usa2-theme',next)}
 function toggleSidebar(){if(window.matchMedia('(max-width: 850px)').matches)setMobile(v=>!v);else setCollapsed(v=>{localStorage.setItem('usa2-sidebar',v?'expanded':'collapsed');return !v})}
 async function logout(){try{await getSupabase().auth.signOut()}finally{setProfile(null);setDetail(null);setPage('dashboard');setFilters(initialFilters);setMenu(false)}}
 if(loading)return <div className="loading-screen"><Logo/><Loading/></div>
 if(!profile)return <Login error={error} onLogin={refreshProfile}/>;
 const admin=profile.role==='admin',role=admin?'Administrador':STORES[profile.store_code||''];
 return <div className={'app-shell '+(collapsed?'sidebar-collapsed':'')}>
  {mobile&&<div className="mobile-scrim" onClick={()=>setMobile(false)}/>}
  <aside className={'sidebar '+(mobile?'mobile-open':'')}>
   <div className="sidebar-brand"><Logo/><button className="icon-btn close-mobile" aria-label="Cerrar menú" onClick={()=>setMobile(false)}><X size={18}/></button></div>
   <div className="sidebar-scroll">{GROUPS.map(g=>{const visible=g.items.filter(n=>admin||['dashboard','inventory'].includes(n.key));return visible.length?<div className="nav-group" key={g.label}><div className="sidebar-label">{g.label}</div><nav aria-label={g.label}>{visible.map(n=><button title={n.label} key={n.key} onClick={()=>navigate(n.key)} className={'nav-link '+(page===n.key?'active':'')} aria-current={page===n.key?'page':undefined}><n.icon size={19} strokeWidth={1.8}/><span>{n.label}</span>{page===n.key&&<span className="nav-active-dot"/>}</button>)}</nav></div>:null})}</div>
   <div className="sidebar-bottom"><span className="avatar side-avatar">{initials(profile.full_name)}</span><div className="side-account"><strong>{profile.full_name}</strong><small>{role}</small></div><button className="icon-btn side-logout" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={logout}><LogOut size={17}/></button></div>
  </aside>
  <div className="workspace"><header className="topbar">
   <div className="header-left"><button className="icon-btn sidebar-toggle" onClick={toggleSidebar} aria-label="Alternar menú" title="Alternar menú">{collapsed?<PanelLeftOpen size={21}/>:<PanelLeftClose size={21}/>}</button><form className="global-search" onSubmit={e=>{e.preventDefault();if(search.trim())showInventory({q:search.trim()})}}><Search size={18}/><input ref={searchRef} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar artículos, códigos o series" aria-label="Buscar inventario"/><kbd>Ctrl K</kbd></form></div>
   <div className="header-right"><button className="icon-btn theme-toggle" onClick={toggleTheme} aria-label={theme==='dark'?'Activar modo claro':'Activar modo oscuro'} title={theme==='dark'?'Modo claro':'Modo oscuro'}>{theme==='dark'?<Sun size={19}/>:<Moon size={19}/>}</button><span className="header-divider"/><div className="account-wrap"><button className="account-button" onClick={()=>setMenu(!menu)} aria-expanded={menu} aria-label="Cuenta de usuario"><span className="avatar">{initials(profile.full_name)}</span><span className="user-name"><b>{profile.full_name}</b><small>{role}</small></span><ChevronDown size={16}/></button>{menu&&<><div className="menu-scrim" onClick={()=>setMenu(false)}/><div className="account-menu"><div><strong>{profile.full_name}</strong><small>{profile.email}</small></div><button onClick={logout}><LogOut size={17}/> Cerrar sesión</button></div></>}</div></div>
  </header>
  <main className="content">
   {page==='dashboard'&&<Dashboard profile={profile} goInventory={showInventory} goImport={()=>navigate('imports')} openItem={openItem} goPhotoModels={()=>{navigate('models');setPendingModelPhotos(true)}}/>}
   {page==='inventory'&&(detail?<ItemDetail id={detail} profile={profile} back={()=>setDetail(null)} notify={setToast}/>:<Inventory profile={profile} filters={filters} setFilters={setFilters} open={setDetail}/>)}
   {admin&&page==='models'&&<Models key={modelBrand+':'+pendingModelPhotos} notify={setToast} initialBrand={modelBrand} pendingPhotos={pendingModelPhotos}/>}
   {admin&&page==='brands'&&<Brands notify={setToast} openModels={b=>{navigate('models');setModelBrand(b)}}/>}
   {admin&&page==='imports'&&<Imports notify={setToast} userId={profile.id}/>}
   {admin&&page==='issues'&&<Issues/>}
   {admin&&page==='users'&&<UsersPanel profile={profile} notify={setToast}/>}
   {admin&&page==='audit'&&<Audit/>}
  </main></div>
  {toast&&<div className="toast" role="status"><span className="toast-dot"/> {toast}</div>}
 </div>
}
function Login({error:initial,onLogin}:{error:string;onLogin:()=>Promise<void>}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(initial),[busy,setBusy]=useState(false),[visible,setVisible]=useState(false);
 useEffect(()=>setError(initial),[initial]);
 async function submit(e:React.FormEvent){e.preventDefault();setError('');setBusy(true);try{const {error}=await getSupabase().auth.signInWithPassword({email:email.trim(),password});if(error)throw Error(error.message);await onLogin()}catch(err){setError(err instanceof Error?err.message:String(err))}finally{setBusy(false)}}
 return <main className="login">
  <section className="login-brand"><div className="login-visual" aria-hidden="true"/><div className="login-brand-top"><Logo/><span className="login-access-label"><LockKeyhole size={15}/> Acceso interno</span></div><div className="login-copy"><h1>Una visión clara<br/>de tu inventario.</h1><p className="login-subtitle">Gestiona artículos, precios y sucursales de USA II desde un solo lugar.</p><div className="login-bottom-summary"><div><Building2 size={21}/><span>6 sucursales</span></div><div><Package size={21}/><span>Control por serie</span></div></div></div><div className="login-foot">USA II · Administración de inventario</div></section>
  <section className="login-content"><div className="login-mobile-logo"><Logo/></div><form onSubmit={submit} className="login-form"><div className="login-form-emblem"><LockKeyhole size={26} strokeWidth={1.7}/></div><h2>Bienvenido de nuevo</h2><p className="muted">Inicia sesión con tu cuenta de USA II.</p><label>Correo electrónico<span className="login-field"><Mail size={19}/><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="nombre@empresa.com" autoComplete="username"/></span></label><label>Contraseña<span className="login-field password-input"><LockKeyhole size={19}/><input type={visible?'text':'password'} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Tu contraseña" autoComplete="current-password"/><button type="button" className="icon-btn" onClick={()=>setVisible(!visible)} aria-label={visible?'Ocultar contraseña':'Mostrar contraseña'}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></span></label>{error&&<ErrorBox>{error}</ErrorBox>}<button className="btn primary login-button" disabled={busy}>{busy?'Ingresando…':'Ingresar al sistema'} {busy?<LoaderCircle className="spin" size={18}/>:<ArrowRight size={18}/>}</button><div className="login-help"><LockKeyhole size={15}/> Acceso exclusivo para personal autorizado.</div></form><footer className="login-right-foot">© {new Date().getFullYear()} USA II</footer></section></main>
}
