-- Cancel only independent, unpaid manual entries; retain full history.
create or replace function public.cancelar_compromisso_gerencial(p_fazenda uuid,p_transacao uuid,p_motivo text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t public.transacoes%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_motivo is null or length(trim(p_motivo)) not between 5 and 300 then raise exception 'Informe o motivo do cancelamento'; end if;
 select * into t from public.transacoes where id=p_transacao and fazenda_id=p_fazenda for update;
 if not found or t.status<>'pendente' or t.origem<>'manual' or t.data_pagamento is not null or t.aquisicao_animal or t.funcionario_id is not null or t.animal_id is not null or exists(select 1 from public.movimentacoes_estoque m where m.transacao_id=t.id) then raise exception 'Lançamento não elegível para cancelamento simples'; end if;
 update public.transacoes set status='cancelado',observacoes=concat_ws(E'\n',nullif(observacoes,''),'Cancelamento: '||trim(p_motivo)) where id=t.id and fazenda_id=p_fazenda;
 return t.id;
end; $$;
revoke execute on function public.cancelar_compromisso_gerencial(uuid,uuid,text) from public,anon;
grant execute on function public.cancelar_compromisso_gerencial(uuid,uuid,text) to authenticated;
create or replace function private.proteger_cancelado() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.status='cancelado' then raise exception 'Lançamento cancelado: histórico protegido'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
create trigger proteger_cancelado before update or delete on public.transacoes for each row execute function private.proteger_cancelado();
