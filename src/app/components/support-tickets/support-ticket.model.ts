export type SupportTicketStatus =
  | 'Open'
  | 'Assigned'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Resolved'
  | 'Completed'
  | 'Closed'
  | 'Reopened'
  | 'New';
export type SupportTicketPriority = 'High' | 'Medium' | 'Low';

export interface SupportTicketDealer {
  dealerCode: string;
  dealerName: string;
  contactName: string;
  mobile: string;
  email: string;
}

export interface SupportTicketDealerOption {
  dealerCode: string;
  dealerName: string;
}

export interface SupportTicketLocation {
  locationCode: string;
  locationName: string;
  locationType: string;
  city: string;
  contactName: string;
  mobile: string;
}

export interface SupportTicketCategory {
  name: string;
  subcategories: SupportTicketSubcategory[];
  teams: string[];
}

export interface SupportTicketSubcategory {
  name: string;
  teamName: string;
}

export interface SupportTicketCategoryMaster {
  id: number;
  name: string;
  isActive: boolean;
  subcategories: SupportTicketSubcategoryMaster[];
}

export interface SupportTicketSubcategoryMaster {
  id: number;
  name: string;
  teamName: string;
  isActive: boolean;
}

export interface SupportTicketAgent {
  userId: string;
  displayName: string;
  phoneNumber?: string | null;
  roleName: string;
  hierarchyOrder: number;
}

export type SupportTicketActivityType =
  | 'EmployeeRemark'
  | 'AskSuperior'
  | 'SupportQuestion'
  | 'TicketReply';

export interface SupportTicketAssignmentOptions {
  departmentName: string;
  zoneNames: string[];
  users: SupportTicketAgent[];
  hasHierarchyMapping: boolean;
}

export interface SupportTicketLookup {
  dealer: SupportTicketDealer | null;
  locations: SupportTicketLocation[];
  categories: SupportTicketCategory[];
  priorities: SupportTicketPriority[];
  statuses: SupportTicketStatus[];
  isSupportAgent: boolean;
  canAskZsm: boolean;
}

export interface SupportTicketAttachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  downloadUrl: string;
}

export interface SupportTicketAssignee {
  userId: string;
  displayName: string;
  phoneNumber?: string | null;
  roleName: string;
}

export interface SupportTicketHistory {
  eventType: string;
  fromValue?: string | null;
  toValue?: string | null;
  note?: string | null;
  changedByDisplayName: string;
  createdAt: string;
  attachments?: SupportTicketAttachment[];
}

export interface SupportTicketApproval {
  id: string;
  requestedByDisplayName: string;
  currentApproverUserId: string;
  currentLevel: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  responseNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DealerChallanBattery {
  position?: number | null;
  serialNumber?: string | null;
  make?: string | null;
  capacity?: string | null;
  chemicalType?: string | null;
}

export interface DealerChallanComponent {
  position?: number | null;
  componentNumber?: string | null;
}

export interface DealerChallanVehicle {
  chassisNo: string;
  registrationNo?: string | null;
  engineNo?: string | null;
  saleDate?: string | null;
  modelName?: string | null;
  colorName?: string | null;
  batteries: DealerChallanBattery[];
  motors: DealerChallanComponent[];
  chargers: DealerChallanComponent[];
  controllers: DealerChallanComponent[];
  converters: DealerChallanComponent[];
  insuranceDate?: string | null;
  policyNo?: string | null;
  policyExpiryDate?: string | null;
  insuranceCompany?: string | null;
}

export interface DealerChallanPartOption {
  partGroupId: number;
  partCode: string;
  description?: string | null;
}

export interface DealerChallanSnapshot extends DealerChallanVehicle {
  dealerCode: string;
  dealerName: string;
  partGroupId: number;
  partGroupName: string;
  partCode: string;
  partDescription: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  dealerCode: string;
  dealerName: string;
  dealerContactName: string;
  dealerPhone: string;
  dealerEmail: string;
  contactPersonName: string;
  contactPersonMobile: string;
  locationCode?: string | null;
  locationName?: string | null;
  category: string;
  subcategory: string;
  priority: SupportTicketPriority;
  remarks: string;
  status: SupportTicketStatus;
  teamName?: string | null;
  assignedUser?: SupportTicketAssignee | null;
  attachments: SupportTicketAttachment[];
  history: SupportTicketHistory[];
  approval?: SupportTicketApproval | null;
  dealerChallan?: DealerChallanSnapshot | null;
  hasUnreadUpdates: boolean;
  unreadActivityCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketPage {
  items: SupportTicket[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface SupportTicketNotification {
  status: string;
  sentCount: number;
  failedCount: number;
  message?: string | null;
}

export interface SupportTicketNotificationItem {
  ticketId: string;
  ticketNumber: string;
  dealerName: string;
  category: string;
  subcategory: string;
  teamName: string;
  status: string;
  updatedAt: string;
  unreadActivityCount: number;
  latestUpdate?: string | null;
}

export interface CreateSupportTicketResponse {
  ticket: SupportTicket;
  notification: SupportTicketNotification;
}

export interface UpdateSupportTicketResponse {
  ticket: SupportTicket;
  notification: SupportTicketNotification;
}

export interface ApplicationPermissionOption {
  menuId: number;
  subMenuId: number;
  menuName: string;
  pageName: string;
  pathName?: string | null;
  currentPermission: number;
}

export interface ApplicationPermissionRequest {
  id: string;
  employeeId: number;
  requestedByDisplayName: string;
  menuId: number;
  subMenuId: number;
  requestedPermission: number;
  pageName: string;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  currentApproverUserId?: string | null;
  currentLevel: number;
  responseNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDealerChallanRequest {
  dealerCode: string;
  chassisNo: string;
  partGroupId: number;
  partCode: string;
  remarks: string;
}
