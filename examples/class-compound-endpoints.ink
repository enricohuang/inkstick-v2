@startuml
title Archive handoff
class Desk
class Index
class Archive
class Inspector
class Vault
Desk "intake" #--+ "lookup" Index : register receipt
Index x--> Archive : route the audit
Archive "2" ^--* "8" Inspector : mark the handoff
Inspector -.- Vault : preserve the finding
@enduml
