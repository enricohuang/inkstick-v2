@startuml
class Control
class Receiver
class Auditor
Control -ri-> Receiver : forward the record
Receiver <-left- Auditor : confirm the handoff
@enduml
