import {useEffect,useState} from 'react';
import {rpc} from './supabase';
export type CatalogOptions={brands:{name:string;active:boolean}[];categories:string[]};
export function useCatalogOptions(){const [options,setOptions]=useState<CatalogOptions>({brands:[],categories:[]}),[catalogError,setCatalogError]=useState('');useEffect(()=>{let live=true;rpc<CatalogOptions>('catalog_options').then(r=>{if(live)setOptions(r)}).catch(()=>{if(live)setCatalogError('No se pudo cargar el catálogo de marcas. Verifica la migración 002 y tu conexión.')});return()=>{live=false}},[]);return {options,catalogError}}
