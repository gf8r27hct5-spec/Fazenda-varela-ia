-- Tenant-consistent references; preserves existing ON DELETE semantics and all data.
-- PostgreSQL >= 15 required for column-specific SET NULL.
set local lock_timeout='5s';
create unique index if not exists qa_animais_fazenda_id_uidx on public.animais(fazenda_id,id);
create unique index if not exists qa_lotes_fazenda_id_uidx on public.lotes(fazenda_id,id);
create unique index if not exists qa_centros_fazenda_id_uidx on public.centros_custo(fazenda_id,id);
alter table public.pesagens
 add constraint pesagens_animal_fazenda_fk foreign key(fazenda_id,animal_id) references public.animais(fazenda_id,id) on delete cascade,
 add constraint pesagens_lote_fazenda_fk foreign key(fazenda_id,lote_id) references public.lotes(fazenda_id,id) on delete cascade;
alter table public.animais
 add constraint animais_lote_fazenda_fk foreign key(fazenda_id,lote_id) references public.lotes(fazenda_id,id) on delete set null(lote_id);
alter table public.transacoes
 add constraint transacoes_animal_fazenda_fk foreign key(fazenda_id,animal_id) references public.animais(fazenda_id,id) on delete set null(animal_id),
 add constraint transacoes_lote_fazenda_fk foreign key(fazenda_id,lote_id) references public.lotes(fazenda_id,id) on delete set null(lote_id),
 add constraint transacoes_centro_fazenda_fk foreign key(fazenda_id,centro_custo_id) references public.centros_custo(fazenda_id,id) on delete set null(centro_custo_id);
