@startuml
skinparam ActivityDiamondFontSize 22
skinparam activity {
  DiamondFontColor DarkBlue
  DiamondFontName Monospaced
}
start
if (Needs seal?) then (inspect)
  :Check seal number;
else (queue)
  :Set aside;
endif
stop
@enduml
