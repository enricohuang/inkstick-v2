@startuml
actor "Receiving desk [[https://example.org/manual/help Help]]" as Desk [[https://example.org/manual/desk{Desk procedures}]]
participant Register
Desk -> Register : record article
url for Register is [[https://example.org/manual/register{Open the register}]]
@enduml
