@startuml
skinparam {
  BackgroundColor #edf5ff/#d8ece0
  DiagramBorderColor Navy
  DiagramBorderThickness 2
  TitleBackgroundColor Ivory
  TitleBorderThickness 1
}
title Dispatch sheet
caption Assigned at the service desk
class Clerk
class Ticket
Clerk --> Ticket : assigns
@enduml
