-- ============================================================
--  SILAB 3D · El panel de administración puede descargar los adjuntos
--  de los clientes (bucket «solicitudes»)
--
--  Lo usa la pestaña Tasadora › «Abrir el proyecto de un cliente»
--  (js/admin-tasadora-solicitudes.js) para abrir en la tasadora los
--  archivos de diseño de una solicitud.
--
--  Hoy el bucket es público y el panel ya puede leerlos por su URL
--  pública; esta política hace que siga funcionando cuando el bucket
--  pase a privado (recomendación de la auditoría: URLs firmadas).
--  Solo da lectura a la sesión del panel (rol authenticated), no a
--  los visitantes.
--
--  Ejecutar una vez en Supabase › SQL Editor.
-- ============================================================

drop policy if exists "solicitudes: admin descarga" on storage.objects;
create policy "solicitudes: admin descarga"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'solicitudes');
