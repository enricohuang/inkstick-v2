@startuml
title Review a shipment
start
label review
:Inspect package;
if (Hold shipment?) then (yes)
  -> request a second inspection;
  goto review
else (no)
  :Seal package;
endif
goto dispatch
label dispatch
:Mark shipment ready;
stop
@enduml
