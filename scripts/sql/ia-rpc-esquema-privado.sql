-- Preserve public RPC names while isolating the privileged implementations.
alter function public.criar_rascunho_ia(uuid,text,text,jsonb) set schema private;
alter function public.finalizar_registro_ia(uuid,text,jsonb) set schema private;
alter function private.criar_rascunho_ia(uuid,text,text,jsonb) set search_path to '';
alter function private.finalizar_registro_ia(uuid,text,jsonb) set search_path to '';
revoke all on function private.criar_rascunho_ia(uuid,text,text,jsonb) from public,anon;
revoke all on function private.finalizar_registro_ia(uuid,text,jsonb) from public,anon;
grant execute on function private.criar_rascunho_ia(uuid,text,text,jsonb) to authenticated;
grant execute on function private.finalizar_registro_ia(uuid,text,jsonb) to authenticated;
create function public.criar_rascunho_ia(p_fazenda uuid,p_tipo text,p_texto text,p_resultado jsonb)
returns uuid language sql security invoker set search_path='' as $rpc$
 select private.criar_rascunho_ia(p_fazenda,p_tipo,p_texto,p_resultado);
$rpc$;
create function public.finalizar_registro_ia(p_id uuid,p_acao text,p_dados jsonb default '{}'::jsonb)
returns uuid language sql security invoker set search_path='' as $rpc$
 select private.finalizar_registro_ia(p_id,p_acao,p_dados);
$rpc$;
revoke all on function public.criar_rascunho_ia(uuid,text,text,jsonb) from public,anon,service_role;
revoke all on function public.finalizar_registro_ia(uuid,text,jsonb) from public,anon,service_role;
grant execute on function public.criar_rascunho_ia(uuid,text,text,jsonb) to authenticated;
grant execute on function public.finalizar_registro_ia(uuid,text,jsonb) to authenticated;
notify pgrst,'reload schema';
