@startuml
title Return desk
start
group **Intake**
  :Scan the return label;
  card "Manual inspection" {
    :Check the seal;
  }
}
partition "Ready shelf"
  :Store the parcel;
}
stop
@enduml
