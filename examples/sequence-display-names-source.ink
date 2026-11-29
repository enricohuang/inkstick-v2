@startuml
boundary "Dispatch counter" as Desk
database 倉庫
queue 17
control Review as dispatch.review

Desk -> "倉庫": Read the reviewed cards
"倉庫" --> "dispatch.review": Checked quantity
"dispatch.review" -> "17": Queue the verified release
@enduml
