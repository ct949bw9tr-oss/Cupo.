-- Borrar la cuenta desde la app (requisito de Apple: la app debe permitir eliminar la cuenta).
-- Borra el usuario de auth (y su perfil por cascada). Las compras y boletas se conservan
-- porque son registros de pago; quedan asociadas al correo, no a la cuenta.
-- Si la persona organiza eventos o tiene retiros, no se borra sola: debe escribir a soporte.
create or replace function public.delete_my_account()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Entra con tu correo.'; end if;
  if exists (select 1 from public.events where owner_id = uid) then
    return jsonb_build_object('ok', false, 'error',
      'Tienes eventos creados en Cupo. Bórralos primero o escríbenos a cuposupport@gmail.com para cerrar tu cuenta.');
  end if;
  if exists (select 1 from public.payouts where owner_id = uid) then
    return jsonb_build_object('ok', false, 'error',
      'Tienes retiros registrados. Escríbenos a cuposupport@gmail.com para cerrar tu cuenta.');
  end if;
  delete from auth.users where id = uid;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
