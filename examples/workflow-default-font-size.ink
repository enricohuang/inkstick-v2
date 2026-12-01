@startuml
skinparam default {
  FontSize 23
}
skinparam ActivityDiamondFontSize 27
start
if (Release ready?) then (carry)
  :Hand over the parcel;
else (wait)
  :Recheck the seal;
endif
stop
@enduml
