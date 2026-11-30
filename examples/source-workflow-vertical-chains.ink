@startuml
!pragma useVerticalIf on
start
if (Record deadline passed?) then (yes)
  :Request an extension;
elseif (Owner is available?) then (yes)
  :Confirm ownership;
elseif (Duty desk can assist?) then (yes)
  :Transfer the intake packet;
else (manual queue)
  :Record for the morning shift;
endif
stop
@enduml
