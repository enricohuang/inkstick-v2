@startuml
skinparam DefaultFontSize 23
skinparam SequenceStereotypeFontSize<<Checked>> 27
title Dispatch log
mainframe Receipt transfer
participant "Dispatch desk" as Desk <<Checked>>
participant "Receipt store" as Store
group Record delivery
  Desk -> Store : send receipt
  note right of Store : retain copy
end
== Handoff ==
... settle ...
@enduml
