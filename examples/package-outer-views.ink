@startuml
title Dispatch package views
package Intake {}
package Ledger {}
package Review {}
package Delivery {}
Intake "1" <|-- "8" Ledger : filing window
Ledger --||> Review : pending approval
Review ==>> Delivery : complete transfer
Intake ..> Delivery : receipt contract
@enduml
