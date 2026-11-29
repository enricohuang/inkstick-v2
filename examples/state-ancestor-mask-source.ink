@startuml
title Dispatch state overview

state ReceiptCheck {
  state Pending
  state Approved
  Pending --> Approved : check receipt
}

state Released
hide ReceiptCheck
@enduml
