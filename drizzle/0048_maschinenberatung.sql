CREATE TABLE machine_advice(
 customer_id TEXT PRIMARY KEY REFERENCES customers(id),
 model TEXT NOT NULL,
 requirements TEXT NOT NULL DEFAULT '',
 updated TEXT NOT NULL
);
