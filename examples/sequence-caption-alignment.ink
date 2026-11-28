@startuml
title Handoff queue
actor "Review team%right_align()Desk" as Desk
participant "Handoff%left_align()Control" as Control
Desk -> Control: Reconcile request%right_align()42
Control --> Desk: Queue remains ready%left_align()Noted
@enduml
