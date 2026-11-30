@startuml
skinparam sequence {
  GroupBackgroundColor SkyBlue
  GroupBodyBackgroundColor FloralWhite
  GroupBorderColor Navy
  GroupBorderThickness 2
  ReferenceBackgroundColor HoneyDew
  ReferenceHeaderBackgroundColor Lavender
  ReferenceBorderColor DarkGreen
}
participant "Tool cabinet" as Cabinet
participant Technician

group Release the tool [With a signed voucher]
  Technician -> Cabinet: Scan voucher
  Cabinet --> Technician: Release socket wrench
end
ref over Technician, Cabinet: Log the tool return
@enduml
