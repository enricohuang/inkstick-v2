@startuml
title Interoffice seal review
|receiving| Receiving desk
start
partition "Inspection record" #LightBlue {
  group "Seal decisions" {
    :Read the arriving record;
    |dispatch| Dispatch desk
    :Verify the dispatch copy;
    |receiving|
    :Confirm the seal number;
  }
}
|dispatch|
:File the signed receipt;
stop
@enduml
