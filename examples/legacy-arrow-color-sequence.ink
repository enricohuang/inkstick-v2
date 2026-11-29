@startuml
skinparam Sequence {
  ArrowColor #bd2922|#294ba7
}
participant Desk
participant Records
Desk -> Records : file the signed release
Records -[#2a7947]> Desk : return the receipt
@enduml
