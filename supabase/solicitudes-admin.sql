-- ============================================================
--  SILAB 3D · El panel de administración puede descargar los adjuntos
--  de los clientes (bucket «solicitudes»)
--
--  Lo usa la pestaña Tasadora › «Abrir el proyecto de un cliente»
--  (js/admin-tasadora-solicitudes.js) para abrir en la tasadora los
--  archivos de diseño de una solicitud.
--
--  Aplicado el 14/12/2026, junto con el paso del bucket a privado
--  (update storage.buckets set public = false where id = 'solicitudes'):
--  los enlaces de los emails son firmados y la web solo sube (INSERT).
--  Solo da lectura a la sesión del panel (rol authenticated), no a
--  los visitantes.
--
--  Ya ejecutado; solo hace falta repetirlo en un proyecto nuevo.
-- ============================================================

drop policy if exists "solicitudes: admin descarga" on storage.objects;
create policy "solicitudes: admin descarga"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'solicitudes');
