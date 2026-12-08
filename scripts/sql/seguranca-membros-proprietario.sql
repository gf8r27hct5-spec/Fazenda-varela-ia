-- Restrict member administration to the actual farm owner.
drop policy membros_acesso on public.fazenda_membros;
create policy membros_leitura on public.fazenda_membros for select to authenticated using(private.usuario_tem_acesso_fazenda(fazenda_id));
create policy membros_proprietario_insert on public.fazenda_membros for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy membros_proprietario_update on public.fazenda_membros for update to authenticated using(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid()))) with check(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy membros_proprietario_delete on public.fazenda_membros for delete to authenticated using(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
