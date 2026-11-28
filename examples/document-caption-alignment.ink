@startuml
left header Warehouse ledger%right_align()Dock 4
title Outbound inventory%right_align()Seal checked
caption Return to the stockroom%left_align()Slot 19
right footer Reference archive%left_align()End
legend : Express handling%right_align()Green tag
class Dispatch
class Ledger
Dispatch --> Ledger : verifies
@enduml
