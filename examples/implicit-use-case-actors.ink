@startuml
usecase "Check manifest" as Verify
usecase "Archive receipt" as Archive
"Dispatch clerk" -right-> Verify : request a check
Verify ..> Archive : include
Verify <-- :Auditor:
@enduml
