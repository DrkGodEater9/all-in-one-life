-- Reagrupa los 14 cursos importados en 4 cursos: Experta, Coursera, FlyRank y Datos Abiertos.
-- Cada curso suelto pasa a ser un grupo de primer nivel dentro del curso nuevo
-- (con su enlace de plataforma como enlace del grupo). Atomico e idempotente.
-- Nota: ya NO correr 1-5 despues de esto (recrearian los 14 cursos sueltos).
do $do$
declare
  uid text := (select id::text from auth.users order by created_at limit 1);
  g record; old record; cid int; gid int; pos int;
begin
  for g in select * from (values
    ('Experta SDDE', 'Rutas y certificaciones de Oracle MyLearn.', 'https://mylearn.oracle.com/ou/story/146553-experta-sdde',
      array['Build with AI and Agents','Build and Architect in the Cloud','Develop Agentic Apps with Oracle AI Database','Transform Business with Fusion Applications','Start Coding with Java','Data Center Skills','Oracle Playbook']),
    ('Coursera', 'Certificados y cursos de Coursera.', 'https://www.coursera.org',
      array['Ciberseguridad de Google','Cybersecurity for Everyone','Google AI Essentials']),
    ('FlyRank AI Internship', 'Tracks del internship de FlyRank y certificaciones de Anthropic Academy.', 'https://internship.flyrank.ai/intern/tracks',
      array['FlyRank AI Internship · Machine Learning','FlyRank AI Internship · General AI Fluency','Anthropic Academy Certifications'])
  ) as t(name, descr, url, olds)
  loop
    if exists (select 1 from "Course" where "userId" = uid and "name" = g.name) then
      raise notice 'Ya existe, se salta: %', g.name; continue;
    end if;
    insert into "Course"("userId","name","description","platformUrl","updatedAt")
    values (uid, g.name, g.descr, g.url, now()) returning id into cid;
    pos := 0;
    for old in select * from "Course" where "userId" = uid and "name" = any(g.olds) order by id loop
      insert into "CourseNode"("courseId","parentId","title","url","position","updatedAt")
      values (cid, null, old."name", old."platformUrl", pos, now()) returning id into gid;
      pos := pos + 1;
      update "CourseNode" set "parentId" = gid where "courseId" = old.id and "parentId" is null;
      update "CourseNode" set "courseId" = cid where "courseId" = old.id;
      delete from "Course" where id = old.id;
    end loop;
  end loop;
end $do$;
