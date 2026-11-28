@startuml
title Parcel handoff
!pragma svgInteractive true
actor Courier
participant Desk
participant Locker
Courier -> Desk : Present pickup code
Desk -> Locker : Look up parcel
Locker --> Desk : Return compartment
Desk --> Courier : Confirm compartment
Courier -> Locker : Enter access code
Locker --> Courier : Release door
Courier -> Locker : Collect parcel
Courier -> Locker : Close door
Locker -> Desk : Record collection
Desk --> Locker : Acknowledge
Desk --> Courier : Send receipt
@enduml
