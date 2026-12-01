@startuml
title Seal inspection desk
class "Intake parcel" as Parcel
class "Seal reader" as Reader
Reader -- Parcel : scans
(Parcel, Reader) .. Inspection : intake record
class Inspection {
  +sealNumber : String
}
@enduml
