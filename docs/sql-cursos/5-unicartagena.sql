-- Importa cursos a TU usuario (el unico de auth.users). Se puede correr en el SQL Editor de Supabase.
-- Es idempotente: si un curso con el mismo nombre ya existe para ese usuario, lo salta.
alter table "CourseNode" add column if not exists "url" text;

create or replace function public._import_nodes(cid int, pid int, items jsonb)
returns void language plpgsql as $f$
declare it jsonb; nid int; pos int := 0;
begin
  for it in select * from jsonb_array_elements(items) loop
    insert into "CourseNode"("courseId","parentId","title","url","position","updatedAt")
    values (cid, pid, it->>'title', it->>'url', pos, now())
    returning id into nid;
    pos := pos + 1;
    if jsonb_typeof(it->'children') = 'array' then
      perform public._import_nodes(cid, nid, it->'children');
    end if;
  end loop;
end $f$;

do $do$
declare
  uid  text  := (select id::text from auth.users order by created_at limit 1);
  data jsonb := $json$[{"name":"Curso Datos Abiertos para IA","description":"Curso de SIMA Extensión de la Universidad de Cartagena para aprender a encontrar, revisar y preparar datos abiertos, y a elegir el tipo de modelo de inteligencia artificial adecuado para cada necesidad de la gestión pública.","imageUrl":null,"platformUrl":"https://simaextension.unicartagena.edu.co/course/view.php?id=211","children":[{"title":"Inicio","children":[{"title":"Bienvenida"},{"title":"Antes de empezar"},{"title":"Guía del estudiante"},{"title":"Foro abierto","children":[{"title":"Foro abierto: Datos abiertos e inteligencia artificial"}]},{"title":"Mesa de Ayuda"},{"title":"Avisos"}],"url":"https://simaextension.unicartagena.edu.co/course/view.php?id=211&section=0"},{"title":"Unidad 1","children":[{"title":"Video de la Unidad 1"},{"title":"Presentación de la Unidad 1"},{"title":"Aplicación interactiva de la Unidad 1"},{"title":"Recurso adicional de la Unidad 1"},{"title":"Autoevaluación de la Unidad 1"}],"url":"https://simaextension.unicartagena.edu.co/course/view.php?id=211&section=1"},{"title":"Unidad 2","children":[{"title":"Video de la Unidad 2"},{"title":"Presentación de la Unidad 2"},{"title":"Aplicación interactiva de la Unidad 2"},{"title":"Recurso adicional de la Unidad 2"},{"title":"Autoevaluación de la Unidad 2"}],"url":"https://simaextension.unicartagena.edu.co/course/view.php?id=211&section=2"},{"title":"Unidad 3","children":[{"title":"Video de la Unidad 3"},{"title":"Presentación de la Unidad 3"},{"title":"Aplicación interactiva de la Unidad 3"},{"title":"Recurso adicional de la Unidad 3"},{"title":"Autoevaluación de la Unidad 3"}],"url":"https://simaextension.unicartagena.edu.co/course/view.php?id=211&section=3"},{"title":"Unidad 4","children":[{"title":"Video de la Unidad 4"},{"title":"Presentación de la Unidad 4"},{"title":"Aplicación interactiva de la Unidad 4"},{"title":"Recurso adicional de la Unidad 4"},{"title":"Autoevaluación de la Unidad 4"},{"title":"Modelos de IA en funcionamiento (opcional)"}],"url":"https://simaextension.unicartagena.edu.co/course/view.php?id=211&section=4"},{"title":"Certificación","children":[{"title":"Evaluación del curso"}],"url":"https://simaextension.unicartagena.edu.co/course/view.php?id=211&section=5"}]}]$json$;
  c jsonb; cid int;
begin
  if uid is null then raise exception 'No hay usuarios en auth.users'; end if;
  for c in select * from jsonb_array_elements(data) loop
    if exists (select 1 from "Course" where "userId" = uid and "name" = c->>'name') then
      raise notice 'Ya existe, se salta: %', c->>'name';
      continue;
    end if;
    insert into "Course"("userId","name","description","imageUrl","platformUrl","updatedAt")
    values (uid, c->>'name', c->>'description', c->>'imageUrl', c->>'platformUrl', now())
    returning id into cid;
    perform public._import_nodes(cid, null, c->'children');
  end loop;
end $do$;

drop function public._import_nodes(int, int, jsonb);
