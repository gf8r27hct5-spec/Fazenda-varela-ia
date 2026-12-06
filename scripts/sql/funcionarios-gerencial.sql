-- Cadastro gerencial de equipe; sem CPF, documentos, cálculo fiscal ou pagamento automático.
create table public.funcionarios (
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 nome text not null check(length(trim(nome)) between 1 and 120),
 funcao text not null check(length(trim(funcao)) between 1 and 100),
 vinculo text not null check(vinculo in ('clt','prestador','diarista','outro')),
 inicio date not null,
 ativo boolean not null default true,
 centro_custo_id uuid references public.centros_custo(id) on delete set null,
 remuneracao_mensal numeric(14,2) not null default 0 check(remuneracao_mensal>=0),
 encargos_estimados numeric(14,2) not null default 0 check(encargos_estimados>=0),
 beneficios_estimados numeric(14,2) not null default 0 check(beneficios_estimados>=0),
 provisoes_estimadas numeric(14,2) not null default 0 check(provisoes_estimadas>=0),
 criado_em timestamptz not null default now(),
 unique(fazenda_id,id)
);
alter table public.funcionarios enable row level security;
revoke all on public.funcionarios from anon,authenticated;
grant select,insert,update on public.funcionarios to authenticated;
create policy funcionarios_proprietario on public.funcionarios for all to authenticated
using (exists(select 1 from public.fazendas f where f.id=funcionarios.fazenda_id and f.proprietario_id=(select auth.uid())))
with check (exists(select 1 from public.fazendas f where f.id=funcionarios.fazenda_id and f.proprietario_id=(select auth.uid())) and (centro_custo_id is null or exists(select 1 from public.centros_custo c where c.id=funcionarios.centro_custo_id and c.fazenda_id=funcionarios.fazenda_id)));
alter table public.transacoes add column funcionario_id uuid, add column folha_competencia date, add column folha_tipo text;
alter table public.transacoes add constraint transacoes_funcionario_fazenda_fk foreign key(fazenda_id,funcionario_id) references public.funcionarios(fazenda_id,id) on delete restrict;
alter table public.transacoes add constraint transacoes_folha_consistente check (
 (funcionario_id is null and folha_competencia is null and folha_tipo is null) or
 (funcionario_id is not null and folha_competencia is not null and folha_tipo is not null and folha_tipo in ('remuneracao','encargos','beneficios') and extract(day from folha_competencia)=1 and date_trunc('month',data_competencia::timestamp)::date=folha_competencia and tipo='despesa')
);
create unique index transacoes_folha_unica on public.transacoes(fazenda_id,funcionario_id,folha_competencia,folha_tipo) where funcionario_id is not null;
create index funcionarios_fazenda_idx on public.funcionarios(fazenda_id);
create or replace function public.gerar_compromisso_funcionario(p_fazenda uuid,p_funcionario uuid,p_competencia date,p_tipo text,p_valor numeric,p_vencimento date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare e public.funcionarios%rowtype; tx uuid; cat text;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_competencia is null or extract(day from p_competencia)<>1 or p_tipo is null or p_tipo not in ('remuneracao','encargos','beneficios') or p_valor is null or p_valor<=0 or p_valor>10000000 or round(p_valor,2)<>p_valor or p_vencimento is null or p_vencimento<p_competencia then raise exception 'Dados inválidos'; end if;
 select * into e from public.funcionarios where id=p_funcionario and fazenda_id=p_fazenda and ativo for update;
 if not found or p_competencia+interval '1 month'<=e.inicio then raise exception 'Funcionário indisponível para o período'; end if;
 if exists(select 1 from public.transacoes where fazenda_id=p_fazenda and funcionario_id=e.id and folha_competencia=p_competencia and folha_tipo=p_tipo) then raise exception 'Compromisso já registrado nesta competência'; end if;
 if e.centro_custo_id is not null and not exists(select 1 from public.centros_custo c where c.id=e.centro_custo_id and c.fazenda_id=p_fazenda and c.ativo) then raise exception 'Centro de custo indisponível'; end if;
 cat:=case p_tipo when 'remuneracao' then 'Mão de obra' when 'encargos' then 'Encargos trabalhistas' else 'Benefícios' end;
 insert into public.transacoes(fazenda_id,funcionario_id,folha_competencia,folha_tipo,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,data_vencimento,status,origem,fornecedor_cliente,observacoes)
 values(p_fazenda,e.id,p_competencia,p_tipo,e.centro_custo_id,'despesa',cat,left(cat||' · '||e.nome,180),p_valor,p_competencia,p_vencimento,'pendente','manual',e.nome,'Compromisso gerencial confirmado; não substitui folha oficial.')
 returning id into tx;
 return tx;
end; $$;
revoke execute on function public.gerar_compromisso_funcionario(uuid,uuid,date,text,numeric,date) from public,anon;
grant execute on function public.gerar_compromisso_funcionario(uuid,uuid,date,text,numeric,date) to authenticated;
