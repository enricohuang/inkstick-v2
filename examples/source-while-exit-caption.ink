@startuml
title Wait for remaining delivery records
start
while (More records?) is (read next)
  :Check the manifest;
endwhile (All manifests checked)
@enduml
