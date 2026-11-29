@startuml
title Catalog service channels
component Collector
component Review
component Index
component Repository
Collector 0)-- Review : incoming envelope
Review #-0)-+ Index : typed review
Index --(0 Repository : dispatch receipt
@enduml
