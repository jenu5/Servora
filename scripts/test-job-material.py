import sqlite3,pathlib
db=sqlite3.connect(':memory:')
for f in sorted(pathlib.Path('drizzle').glob('*.sql')):db.executescript(f.read_text())
q=db.execute
q("insert into staff(id,name,email,phone,role,region)values('t','T','','','Technik','')")
q("insert into stock(id,sku,name,purchase,sale,minimum,location,supplier)values('s','s','S',2,3,0,'','')")
for j in ('a','b'):
 q("insert into jobs(id,title,type,status,priority,address,phone,detail,start,duration,report,minutes,parts,created,staff_id)values(?,'T','Störung','Offen','Normal','','','','',60,'',0,'','2026-12-02','t')",(j,))
 q("insert into job_material_plan(job_id,stock_id,qty,created,pending_delivery)values(?,'s',2,?,1)",(j,j))
q("insert into purchase_requests values('order','s',2,'Freigegeben','2026','office')")
q("insert into stock_moves(id,stock_id,delta,reason,created)values('receipt','s',2,'Wareneingang','2026')")
q("update purchase_requests set status='Eingegangen'")
assert q("select job_id,held,receipt from job_material_availability order by job_id").fetchall()==[('a',2,'order'),('b',0,None)]
try:q("insert into job_parts(job_id,stock_id,qty,label,price)values('b','s',1,'x',0)");raise AssertionError()
except sqlite3.IntegrityError:pass
q("update job_material_plan set holder='t' where job_id='a'")
assert q("select quantity from vehicle_stock").fetchone()==(2,)
assert q("select quantity from stock").fetchone()==(0,)
q("insert into job_parts(job_id,stock_id,qty,label,price,inventory_source,inventory_staff_id)values('a','s',1,'x',0,'vehicle','t')")
assert q("select need,held from job_material_availability where job_id='a'").fetchone()==(1,1)
q("insert into vehicle_moves(id,staff_id,stock_id,job_id,delta,reason,employee,created)values('debit','t','s','a',-1,'Rapportfreigabe','office','2026')")
q("update jobs set review_state='Freigegeben' where id='a'")
assert q("select quantity from vehicle_stock").fetchone()==(1,)
assert q("select count(*) from job_material_availability where job_id='a'").fetchone()==(0,)
print('PASS delivery link, FIFO, reservations, pickup and actual consumption')
