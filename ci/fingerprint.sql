-- Empreinte d'une base : lignes et contenu de chaque table, puis nombre d'objets.
select format('select %L, count(*), md5(coalesce(string_agg(t::text, chr(10) order by t::text), %L)) from %I t', tablename, '', tablename)
from pg_tables where schemaname = 'public' order by 1 \gexec
select 'séquence ' || sequencename, last_value, '' from pg_sequences where schemaname = 'public' order by 1;
-- Après restauration, PostgreSQL écrit autrement les conversions et parenthèses d'une même condition.
select 'politiques', count(*), md5(string_agg(p::text, '' order by p::text)) from pg_policies p;
select 'contraintes', count(*), md5(string_agg(regexp_replace(pg_get_constraintdef(oid), '::character varying|::text|[][() ]', '', 'g'), '' order by conname, conrelid::regclass::text)) from pg_constraint where connamespace = 'public'::regnamespace;
select 'index', count(*), md5(string_agg(regexp_replace(indexdef, '::character varying|::text|[][() ]', '', 'g'), '' order by indexname)) from pg_indexes where schemaname = 'public';
