@startuml
skinparam diagramBorderColor #735c55
skinparam diagramBorderThickness 5
title Stock intake
class Receipt
class Pallet
Receipt --> Pallet : records
newpage
skinparam diagramBorderColor #3d727a
title Release approval
class Release
class Inspector
Inspector --> Release : signs
@enduml
