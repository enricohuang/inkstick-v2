@startuml
title Dispatch relationships
!pragma svgInteractive true
skinparam pathHoverColor #8358a6
package Dispatch {
  class Desk
  class Courier
}
class Receipt
class Storage
class Rack
Desk --> Courier : dispatch
Courier --> Receipt : acknowledge
Storage --> Rack : hold
@enduml
