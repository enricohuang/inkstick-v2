@startuml
start
switch (Seal condition?)
case (Intact)
  :Record the inspection;
case (Loose)
  :Replace the seal;
case (Missing)
  :Request supervisor review;
  stop
endswitch
:Send the manifest;
stop
@enduml
