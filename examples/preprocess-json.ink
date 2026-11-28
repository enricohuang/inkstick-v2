@startuml
!$parcels = [
  {"code": "north", "weight": 1.20},
  {"code": "south", "weight": 3.05}
]
!foreach $parcel in $parcels
Desk -> Locker: Weigh $parcel.code at $parcel.weight kg
!endfor
@enduml
