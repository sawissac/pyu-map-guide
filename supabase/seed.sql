-- Written by scripts/seed.mjs from src/data. Run it once, after schema.sql.

do $$ begin
  if exists (select 1 from public.buildings) then
    raise exception 'The database already has buildings, so nothing was added';
  end if;
end $$;

insert into public.buildings (slug, name, detail, local_name, about, use, floors) values
  ('arena', 'Saithantham Arena', 'Sports and events hall', 'อาคารสายธารธรรม', null, 'arena', null),
  ('student-development', 'Student Development', 'Pantagorn Building', 'อาคารพันธกร', null, 'students', null),
  ('ec', 'Religious Affairs', 'Eksampan Building', 'อาคารเอกสัมพันธ์', 'Home of Religious Affairs.', 'faith', 2),
  ('pc', 'Graduate and International Studies', 'Pentecost Building', 'อาคารเพ็นเทคอสต์', 'Home of Graduate and International Studies.', 'graduate', 4),
  ('chapel', 'Henry R. Luce Chapel', 'University chapel', 'โบสถ์เฮนรี่ ลูซ', null, 'chapel', null),
  ('sr', 'Sirindhorn Learning Resource Center', 'University library', 'อาคารศูนย์ทรัพยากรการเรียนรู้สิรินธร', 'The university library.', 'library', 4),
  ('vv', 'Information Technology', 'Vivorn Building', 'อาคารวิวรณ์', 'Home of Information Technology.', 'computing', null),
  ('pete-cafe', 'Pete Cafe', 'Coffee shop', 'Pete Cafe', null, 'shop', null),
  ('canteen', 'Canteen', 'University canteen', 'โรงอาหาร', null, 'shop', null),
  ('boonnak-shop', 'Boonnak Shop', 'Campus shop', 'บุนนาคช็อป', null, 'shop', null),
  ('panyajarn', 'Panyajarn', 'Panyajarn Building', 'อาคารปัญญาจารย์', null, 'office', 2),
  ('pg', 'Office of the President', 'Patomgarn Building', 'อาคารปฐมกาล', 'The Office of the President.', 'president', null),
  ('ch', 'Chaloem Prakiat', 'Chaloem Prakiat Building', 'อาคารเฉลิมพระเกียรติ', null, 'hall', 4),
  ('cp', 'Science and Technology', 'Chumpon Building', 'อาคารชุมพล', 'Home of Science and Technology.', 'science', 4),
  ('nehemiah', 'Nehemiah', 'Nehemiah Building', 'อาคารเนหะมีห์', null, 'hall', 2),
  ('pt', 'Social Science', 'Pantasanya Building', 'อาคารพันธสัญญา', 'Home of Social Science.', 'society', null),
  ('bb', 'Humanities', 'Benjaban Building', 'อาคารเบญจบรรณ', 'Home of Humanities.', 'humanities', null),
  ('tr', 'Business Administration', 'Trinity Building', 'อาคารทรินิตี้', 'Home of Business Administration.', 'business', null),
  ('pv', 'Faculty of Law', 'Puvinichchai (Judges) Building', 'อาคารวินิจฉัย', 'Home of the Faculty of Law.', 'law', 4),
  ('ps', 'Communication Arts', 'Pragasoke Building', 'อาคารประกาศก', 'Home of Communication Arts.', 'media', null),
  ('gk', 'Classrooms', 'Gittikoon Building', 'อาคารกิตติคุณ', 'A building of classrooms.', 'classrooms', 2),
  ('sport-field', 'Sport field', 'Track, football pitch and courts', null, null, 'sport', null),
  ('v-residence-a', 'V Residence, Building A', 'Condominium, north of the campus', null, null, 'hall', null),
  ('v-residence-b', 'V Residence, Building B', 'Condominium, north of the campus', null, null, 'hall', null),
  ('v-community', 'V Community', 'Restaurants, shops and offices, north of the campus', null, null, 'shop', null),
  ('main-gate', 'Main Gate', 'By the highway', null, null, 'gate', null),
  ('west-gate-house', 'West Gate', 'By the river', null, null, 'gate', null),
  ('stop-main', 'Songthaew Stop', 'Inside the Main Gate', null, null, 'stop', null),
  ('stop-boonnak', 'Songthaew Stop', 'Near Boonnak Shop', null, null, 'stop', null),
  ('atm-boonnak', 'ATM', 'Beside Boonnak Shop', null, null, 'atm', null),
  ('atm-ptt', 'ATM', 'PTT station, by the highway', null, null, 'atm', null),
  ('seven-ptt', '7-Eleven', 'PTT station, by the highway', null, null, 'store', null);

insert into public.building_codes (building_id, code, position)
select b.id, v.code, v.position
from (values
  ('ec', 'EC', 1),
  ('pc', 'PC', 1),
  ('sr', 'SR', 1),
  ('vv', 'VV', 1),
  ('pg', 'PG', 1),
  ('ch', 'CH', 1),
  ('cp', 'CP', 1),
  ('pt', 'PT', 1),
  ('bb', 'BB', 1),
  ('tr', 'TR', 1),
  ('pv', 'PV', 1),
  ('ps', 'PS', 1),
  ('gk', 'GK', 1),
  ('v-residence-a', 'A', 1),
  ('v-residence-b', 'B', 1)
) as v (slug, code, position) join public.buildings b using (slug);

insert into public.rooms (building_id, code_id, floor, number, purpose)
select b.id, c.id, v.floor, v.number, v.purpose
from (values
  ('pc', 'PC', 1, '101', null),
  ('pc', 'PC', 1, '102', null),
  ('pc', 'PC', 1, '103', 'Teachers’ office'),
  ('pc', 'PC', 1, '104', null),
  ('pc', 'PC', 1, '105', null),
  ('pc', 'PC', 1, '106', null),
  ('pc', 'PC', 1, '107', null),
  ('pc', 'PC', 2, '201', null),
  ('pc', 'PC', 2, '202', null),
  ('pc', 'PC', 2, '203', null),
  ('pc', 'PC', 2, '204', null),
  ('pc', 'PC', 2, '205', null),
  ('pc', 'PC', 2, '206', null),
  ('pc', 'PC', 2, '207', null),
  ('pc', 'PC', 3, '301', null),
  ('pc', 'PC', 3, '302', null),
  ('pc', 'PC', 3, '303', null),
  ('pc', 'PC', 3, '304', null),
  ('pc', 'PC', 3, '305', null),
  ('pc', 'PC', 3, '306', null),
  ('pc', 'PC', 3, '307', null),
  ('pc', 'PC', 4, '401', null),
  ('pc', 'PC', 4, '402', null),
  ('pc', 'PC', 4, '403', null),
  ('pc', 'PC', 4, '404', null),
  ('pc', 'PC', 4, '405', null),
  ('pc', 'PC', 4, '406', null),
  ('pc', 'PC', 4, '407', null)
) as v (slug, code, floor, number, purpose)
join public.buildings b using (slug)
left join public.building_codes c on c.code = v.code;

insert into public.map_points (kind, label, x, y) values
  ('junction', 'A1', 881.96, -94.23),
  ('junction', 'A2', 942.21, -83.00),
  ('junction', 'A3', 997.00, -82.00),
  ('junction', 'A4', 1067.35, -97.55),
  ('junction', 'A5', 956.18, 35.51),
  ('junction', 'A6', 1020.15, 52.04),
  ('junction', 'A7', 664.99, 119.91),
  ('junction', 'A8', 994.82, 162.98),
  ('junction', 'A9', 807.17, 242.42),
  ('junction', 'A10', 1060.54, 327.97),
  ('junction', 'A11', 570.30, 432.12),
  ('junction', 'A12', 1062.91, 434.95),
  ('junction', 'A13', 627.78, 670.84),
  ('junction', 'A14', 1055.56, 572.34),
  ('junction', 'A15', 1075.04, 614.32),
  ('junction', 'A16', 285.78, 854.20),
  ('junction', 'A17', 437.67, 776.39),
  ('junction', 'A18', 715.53, 823.10),
  ('junction', 'A19', 750.87, 778.93),
  ('junction', 'A20', 422.00, 255.00),
  ('junction', 'A21', 568.01, 345.00),
  ('junction', 'B1', 592.29, 872.66),
  ('junction', 'B2', 349.79, 997.04),
  ('junction', 'B3', 514.78, 921.98),
  ('junction', 'B4', 560.04, 1017.40),
  ('junction', 'B5', 803.33, 972.78),
  ('junction', 'B6', 78.90, 1171.12),
  ('junction', 'B7', 131.71, 1088.33),
  ('junction', 'B8', 386.11, 1078.77),
  ('junction', 'B9', 435.04, 1172.78),
  ('junction', 'B10', 598.41, 1088.88),
  ('junction', 'B11', 643.08, 1176.73),
  ('junction', 'B12', 916.63, 1146.48),
  ('junction', 'B13', 439.84, 1269.92),
  ('junction', 'B14', 594.11, 1208.01),
  ('junction', 'B15', 764.05, 1275.93),
  ('junction', 'B16', 993.41, 1309.59),
  ('junction', 'B17', 1098.59, 1271.58),
  ('junction', 'B18', 923.96, 1320.97),
  ('junction', 'C1', 1193.56, 665.36),
  ('junction', 'C2', 1298.55, 698.63),
  ('junction', 'C3', 1445.00, 715.00),
  ('junction', 'C4', 1671.61, 796.36),
  ('junction', 'C5', 1675.86, 853.71),
  ('junction', 'C6', 1752.26, 775.28),
  ('junction', 'C7', 1790.04, 843.07),
  ('junction', 'C8', 1674.93, 929.16),
  ('junction', 'C9', 1742.38, 900.18),
  ('junction', 'C10', 1166.85, 1245.23),
  ('junction', 'D1', 2707.73, 523.52),
  ('junction', 'D2', 2806.44, 443.54),
  ('junction', 'D3', 1964.92, 605.33),
  ('junction', 'D4', 1980.36, 684.03),
  ('junction', 'D5', 2461.67, 615.97),
  ('junction', 'D6', 2470.78, 647.43),
  ('junction', 'D7', 2610.50, 600.50),
  ('junction', 'D8', 2138.00, 864.00),
  ('junction', 'D9', 1897.74, 1019.23),
  ('junction', 'D10', 1969.35, 1005.87),
  ('junction', 'D11', 1955.17, 1076.07);

insert into public.activities (name, description) values
  ('IT Club', 'Student club'),
  ('IT Pro 2', 'Student club');

insert into public.activity_sessions (activity_id, building_id, room_id, on_date, start_time, end_time)
select a.id, b.id, r.id, v.on_date::date, v.start_time::time, v.end_time::time
from (values
  ('IT Club', 'pc', 'PC101', '2026-12-29', '09:00', '12:00'),
  ('IT Pro 2', 'pc', 'PC102', '2026-12-29', '09:00', '12:00')
) as v (activity, slug, room, on_date, start_time, end_time)
join public.activities a on a.name = v.activity
join public.buildings b using (slug)
left join (public.rooms r join public.building_codes c on c.id = r.code_id) on r.building_id = b.id and c.code || r.number = v.room;
