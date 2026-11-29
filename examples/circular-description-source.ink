@startuml
node "Dispatch host" as Host
interface "Receipt archive contract" as Archive
circle "Approved for filing" as Ready
Host -right-> Archive : submit the signed receipt
Archive -right-> Ready : record the approval
@enduml
