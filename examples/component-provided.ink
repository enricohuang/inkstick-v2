component [Invoice service] as Invoice
interface "Invoice access" as Access
() "Ledger events" as Ledger
Invoice - Access
Invoice ..> Ledger : publishes
