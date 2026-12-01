@startuml
title Loan desk return record
class Counter
class Receipt
class Ledger
Counter "1" *-- "copies" Receipt : - sign returned tool()
Receipt <-- Ledger : > # file\nafter inspection
Ledger o-- Counter : ~ reconcile copies
Counter -- Ledger : \+ keep this sign as text
@enduml
