-- Preparação para homologação; não aplicar isoladamente.
create table public.analises_solo (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 piquete_id uuid not null references public.piquetes(id) on delete restrict,
 laboratorio text not null check(length(trim(laboratorio)) between 1 and 200),
 amostra text not null check(length(trim(amostra)) between 1 and 150),
 coleta date, entrada_lab date, emissao date,
 profundidade_inicio numeric not null check(profundidade_inicio between 0 and 300),
 profundidade_fim numeric not null check(profundidade_fim>profundidade_inicio and profundidade_fim<=300),
 cultura text not null check(length(trim(cultura)) between 1 and 120),
 resultados jsonb not null check(jsonb_typeof(resultados)='array' and jsonb_array_length(resultados) between 1 and 100),
 usuario_id uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 check(coleta is not null or entrada_lab is not null or emissao is not null),
 check(coleta is null or entrada_lab is null or coleta<=entrada_lab),
 check(entrada_lab is null or emissao is null or entrada_lab<=emissao),
 check(coleta is null or emissao is null or coleta<=emissao)
);
alter table public.analises_solo enable row level security;
revoke all on public.analises_solo from public,anon,authenticated;
grant select,insert on public.analises_solo to authenticated;
create policy solo_select on public.analises_solo for select to authenticated using (exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy solo_insert on public.analises_solo for insert to authenticated with check (usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=analises_solo.fazenda_id and f.proprietario_id=(select auth.uid())) and exists(select 1 from public.piquetes p where p.id=analises_solo.piquete_id and p.fazenda_id=analises_solo.fazenda_id));
create index analises_solo_area_idx on public.analises_solo(fazenda_id,piquete_id,coleta desc);
-- Antes de ativar: validação SQL dos analitos/unidades, backup, testes de isolamento, interface e anexos privados.

create function private.validar_analise_solo() returns trigger language plpgsql security invoker set search_path='' as $$
declare item jsonb; catalog constant jsonb := '{"ph_h2o":["pH"],"ph_cacl2":["pH"],"ph_smp":["pH"],"p_mehlich":["mg/dm³"],"p_resina":["mg/dm³"],"p_rem":["mg/dm³"],"k":["cmolc/dm³","mg/dm³"],"ca":["cmolc/dm³"],"mg":["cmolc/dm³"],"al":["cmolc/dm³"],"h_al":["cmolc/dm³"],"sb":["cmolc/dm³"],"ctc_t":["cmolc/dm³"],"ctc_T":["cmolc/dm³"],"v":["%"],"m":["%"],"sat_ca":["%"],"sat_mg":["%"],"sat_k":["%"],"sat_h":["%"],"s":["mg/dm³"],"zn":["mg/dm³"],"b":["mg/dm³"],"fe":["mg/dm³"],"cu":["mg/dm³"],"mn":["mg/dm³"],"mo":["%","g/kg","g/dm³"],"carbono":["g/kg","g/dm³","%"],"argila":["%"],"areia":["%"],"silte":["%"],"ad":["mm/cm"]}'::jsonb; seen text[] := array[]::text[]; k text; u text; st text; v numeric;
begin
 for item in select value from pg_catalog.jsonb_array_elements(new.resultados) loop
 if jsonb_typeof(item) is distinct from 'object' then raise exception 'Resultado inválido'; end if;
 k:=item->>'analyte'; u:=item->>'unit'; st:=item->>'status';
 if k is null or u is null or st is null or not (catalog ? k) or not ((catalog->k) ? u) or st not in ('measured','not_requested','unknown') or jsonb_typeof(item->'method') is distinct from 'string' or length(item->>'method')>150 then raise exception 'Analito, unidade ou método inválido'; end if;
 if (k||':'||u||':'||(item->>'method'))=any(seen) then raise exception 'Resultado duplicado'; end if;
 seen:=array_append(seen,k||':'||u||':'||(item->>'method'));
 if st='measured' then
 if jsonb_typeof(item->'value') is distinct from 'number' then raise exception 'Valor numérico obrigatório'; end if;
 v:=(item->>'value')::numeric;
 if v<0 or v>1000000000 or (u='%' and v>100) or (u='pH' and v>14) then raise exception 'Valor fora dos limites'; end if;
 elsif jsonb_typeof(item->'value') is distinct from 'null' then raise exception 'Resultado ausente deve ser nulo'; end if;
 end loop;
 return new;
end; $$;
create trigger validar_analise_solo before insert on public.analises_solo for each row execute function private.validar_analise_solo();

create unique index analises_solo_identidade_idx on public.analises_solo(fazenda_id,piquete_id,lower(trim(laboratorio)),lower(trim(amostra)),coalesce(coleta,entrada_lab,emissao),profundidade_inicio,profundidade_fim);
