-- Fase 4 · Medio de pago "puntos" (canje de fidelización).
-- Va en su propio archivo: un valor nuevo de enum no se puede usar en la misma transacción que lo crea.
alter type public.metodo_pago add value if not exists 'puntos';
