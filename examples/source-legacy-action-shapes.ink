title Authorize a dispatch
skinparam activityShape octagon
skinparam activityShape<<approval>> roundBox
(*) --> "Check the shipping seal" as check
check --> "Approve the dispatch" as approve <<approval>>
approve --> "Record the handoff" as record
record --> (*)
