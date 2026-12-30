package com.muamalat.mdirect.service.master;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ActivityPolicyTest {
  @Test
  void callActivitiesAreNeverCountedAsVisit() {
    assertEquals(ActivityPolicy.ActivityCategory.CALL, ActivityPolicy.classify("CALL", "Call"));
    assertEquals(ActivityPolicy.ActivityCategory.CALL, ActivityPolicy.classify("CALL", "Telepon"));
    assertEquals(
        ActivityPolicy.ActivityCategory.CALL, ActivityPolicy.classify("DEMO-CALL", "Demo Call"));
    assertEquals(
        ActivityPolicy.ActivityCategory.CALL,
        ActivityPolicy.classify("SERVICE_CALL", "Service Call"));
    assertEquals(
        ActivityPolicy.ActivityCategory.CALL,
        ActivityPolicy.classify("FOLLOW_UP_TELE", "Follow Up TELE"));
    assertEquals(
        ActivityPolicy.ActivityCategory.CALL,
        ActivityPolicy.classify("FOLLOW_UP_FLOW_RATE", "Follow Up Flow Rate"));
    assertEquals(
        ActivityPolicy.ActivityCategory.CALL,
        ActivityPolicy.classify("CUSTOM_CALL_PKS", "Call Follow Up PKS"));
    assertFalse(ActivityPolicy.isVisit("CALL", "Call"));
    assertFalse(ActivityPolicy.requiresGeotag("SERVICE_CALL", "Service Call"));
    assertFalse(ActivityPolicy.requiresGeotag("FOLLOW_UP_TELE", "Follow Up TELE"));
  }

  @Test
  void visitActivitiesAreCountedAsVisitAndRequireGeotag() {
    assertEquals(ActivityPolicy.ActivityCategory.VISIT, ActivityPolicy.classify("VISIT", "Visit"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT, ActivityPolicy.classify("VISIT", "Kunjungan"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT, ActivityPolicy.classify("DEMO-VISIT", "Demo Visit"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT,
        ActivityPolicy.classify("JOINT_VISIT", "Joint Visit"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT,
        ActivityPolicy.classify("AKAD_PEMBIAYAAN", "Akad Pembiayaan"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT,
        ActivityPolicy.classify("SERVICE_WALK_IN", "Service Walk in Customer"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT, ActivityPolicy.classify("PROSES_PKS", "Proses PKS"));
    assertEquals(
        ActivityPolicy.ActivityCategory.VISIT,
        ActivityPolicy.classify("CUSTOM_TM", "Tatap Muka Nasabah"));
    assertTrue(ActivityPolicy.isVisit("JOINT_VISIT", "Joint Visit"));
    assertTrue(ActivityPolicy.requiresGeotag("AKAD_PEMBIAYAAN", "Akad Pembiayaan"));
  }

  @Test
  void nonCallNonVisitActivitiesAreOther() {
    assertEquals(
        ActivityPolicy.ActivityCategory.OTHER,
        ActivityPolicy.classify("MAKING_PROPOSAL", "Making Proposal"));
    assertEquals(
        ActivityPolicy.ActivityCategory.OTHER, ActivityPolicy.classify("RENCANA", "Rencana"));
    assertFalse(ActivityPolicy.isCall("RENCANA", "Rencana"));
    assertFalse(ActivityPolicy.isVisit("RENCANA", "Rencana"));
  }
}
