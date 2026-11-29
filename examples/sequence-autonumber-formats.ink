@startuml
participant "Receiving desk" as Desk
participant "Review tray" as Tray
autonumber 15 2 "['R'000]"
Desk -> Tray : Open a numbered receipt
Tray --> Desk : Check the batch reference
autonumber stop
Desk -> Tray : Request an unnumbered correction
autonumber resume 3 "(000.00)"
Tray --> Desk : Supply the corrected reference
Desk -> Tray : Mark the final receipt
@enduml
