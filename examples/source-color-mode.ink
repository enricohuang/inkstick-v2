@startuml
!define PROOF_MODE reverse
skinparam monochrome true
skinparam backgroundColor #e9f2fc
title Night dispatch proof
participant "Loading desk" as Desk
participant "Dispatch office" as Office
Desk -[#bc3152]> Office : Confirm cargo seal
Office --> Desk : Retain the receipt
skinparam monochrome PROOF_MODE
@enduml
