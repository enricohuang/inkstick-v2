@startuml
skinparam DefaultFontSize -23
title Dispatch log
class Parcel <<Checked>> {
  +seal : Seal
  +release() : Receipt
}
class Dock
Parcel --> Dock : send
@enduml
