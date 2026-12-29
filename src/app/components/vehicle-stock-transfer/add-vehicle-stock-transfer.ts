// src\app\components\vehicle-stock-transfer\add-vehicle-stock-transfer.ts
import { Component, OnInit } from '@angular/core';
import { PrefixService } from '../../core/services/prefix';
import { StorageService } from '../../core/services/storage';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { EmployeeMasterService } from '../../core/services/employee-master';
import { LocationMasterService } from '../../core/services/location-master-service';
import { ChassisSearchService } from '../../core/services/chassis-search-service';
import { VehicleStockTransferService } from '../../core/services/vehicle-stock-transfer-service';
import { ActivatedRoute, Router } from '@angular/router';
import { EmployeeDesignations } from '../../constant';
import { ToastService } from '../../shared/toaster/toast-service';
import { LoaderService } from '../../core/services/loader';

@Component({
  selector: 'app-add-vehicle-stock-transfer',
  imports: [FormsModule, CommonModule],
  templateUrl: './add-vehicle-stock-transfer.html',
  styleUrl: './add-vehicle-stock-transfer.scss',
})
export class AddVehicleStockTransfer implements OnInit {
  today = new Date().toISOString().split('T')[0];
  vehicleList: any[] = [];
  model: any = {
    transferNo: '',
    transferDate: this.today,
    fromDealerCode: '',
    toDealerCode: '',
    issuingLocation: null,
    issuingStaff: null,
    receivingLocation: null,
    receivingStaff: null,
    remark: '',
    vehicleDetails: [
      {
        chassisNo: '',
        itemCode: '',
        rate: 0,
        batteryMake: '',
        modelName: '',
        motorNo:'',
        colour: '',
        mfgYear: null,
        keyNo: '',
        batteryCapacity: '',
        batteryNo: '',
        charger: '',
        convertor: '',
        controller: '',
        fameII: 0,
        margin:0,
        total:0
      }
    ]
  };
  employeeList: any[] = [];
  filteredIssueEmployeeList: any[] = [];
  filteredReceiveEmployeeList: any[] = [];
  locationList: any[] = [];
  filteredIssuingLocationList: any[] = [];
  filteredReceivingLocationList: any[] = [];
  chassisDetails: any[] = [];
  filteredChassis: any[] = [];

  showChassisDropdown: boolean = false;
  showChassisNotFound: boolean = false;
  editIndex: number = -1;
  isEditMode: boolean;

  constructor(private prefixService: PrefixService, private storageService: StorageService,
    private employeeMasterService: EmployeeMasterService,
    private locationMasterService: LocationMasterService,
    private chassisSearchService: ChassisSearchService,
    private vehicleStockTransferService: VehicleStockTransferService,
    private router: Router,
    private route: ActivatedRoute,
    private toaster: ToastService,
    private loader: LoaderService
  ) { }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.getNextTransferNo();
    this.getEmployeesByDesignation();
    this.getLocations();
    if (id) {
      this.isEditMode = true;
      this.getVehicleStockTransferById(parseInt(id));
    }
  }

  getNextTransferNo() {
    const dealerCode = this.storageService.getDealerCode();
    this.prefixService.getPrefixByDealerByModule(dealerCode, 'vehicle_transfer').subscribe({
      next: (data) => {
        this.model.transferNo = data;
      }
    });
  }

  getEmployeesByDesignation() {
    let dealerCode = '';
    const isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    if (!isSuperAdmin) {

      dealerCode = this.storageService.getDealerCode();
    }
    this.employeeMasterService.getEmployeesByDesignation(dealerCode, "1").subscribe({
      next: (data) => {
        this.employeeList = Array.isArray(data) ? data : [];
        this.filteredIssueEmployeeList = this.model.issuingLocation
          ? this.getEmployeesForLocation(this.model.issuingLocation)
          : this.employeeList;
        this.filteredReceiveEmployeeList = this.model.receivingLocation
          ? this.getEmployeesForLocation(this.model.receivingLocation)
          : this.employeeList;
      },
      error: (error) => {
        console.error('Employee load error for vehicle stock transfer', error);
        this.employeeList = [];
        this.filteredIssueEmployeeList = [];
        this.filteredReceiveEmployeeList = [];
        this.toaster.show('Unable to load employees for vehicle stock transfer.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private getEmployeesForLocation(locationCode: string | null): any[] {
    const selectedLocationCode = String(locationCode ?? '').trim().toLowerCase();
    if (!selectedLocationCode) {
      return [];
    }

    return this.employeeList.filter((employee) =>
      String(employee.locationCode ?? employee.LocationCode ?? '')
        .split(',')
        .some((code: string) => code.trim().toLowerCase() === selectedLocationCode)
    );
  }

  onReceivingLocationChange() {
    this.filteredIssuingLocationList = this.locationList.filter(x => x.locCode !== this.model.receivingLocation);
    this.filteredReceiveEmployeeList = this.getEmployeesForLocation(this.model.receivingLocation);
  }

  getLocations() {
    let dealerCode = null;
    const isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    if (!isSuperAdmin) {

      dealerCode = this.storageService.getDealerCode();
    }
    this.locationMasterService.getLocationList(dealerCode).subscribe({
      next: (data) => {
        this.locationList = data.filter(x => Number(x.locareadidNo) === 1);
        this.filteredIssuingLocationList = this.locationList;
        this.filteredReceivingLocationList = this.locationList;
      }
    });
  }

  onIssuingLocationChange() {
    this.filteredReceivingLocationList = this.locationList.filter(x => x.locCode !== this.model.issuingLocation);
    this.filteredIssueEmployeeList = this.getEmployeesForLocation(this.model.issuingLocation);
    this.chassisSearchService.getChassisDetailsByLocationCode(this.model.issuingLocation).subscribe({
      next: (data) => {

console.log(data);
        this.chassisDetails = data;
        this.filteredChassis = [...data];
      }
    });
  }

  filterChassis() {
    const search = (this.model.chassisNo || '').toLowerCase().trim();
    if (!search) {
      this.filteredChassis = [...this.chassisDetails];
      this.showChassisNotFound = false;
      return;
    }
    this.filteredChassis = this.chassisDetails.filter(x => x.chassisNo?.toLowerCase().includes(search));
    this.showChassisNotFound = this.filteredChassis.length === 0;
  }

  onFocusChassis() {
    this.filteredChassis = [...this.chassisDetails];
    this.showChassisDropdown = true;
    this.showChassisNotFound = false;
  }

  onBlurChassis() {
    setTimeout(() => {
      this.showChassisDropdown = false;
    }, 200);
  }

  selectChassis(chassis: any) {
    this.model.chassisNo = chassis.chassisNo;
    this.model.modelName = chassis.modelName;
    this.model.colour = chassis.colour;
    this.model.itemCode = chassis.itemCode;
    this.model.rate = chassis.rate;
    this.model.batteryMake = chassis.batteryMake;
    this.model.batteryCapacity = chassis.batteryCapacity;
    this.model.batteryNo = chassis.batteryNo;
    this.model.charger = chassis.charger;
    this.model.convertor = chassis.convertor;
    this.model.controller = chassis.controller;
    this.model.fameII = chassis.fameII;
    this.model.mfgYear = chassis.mfgYear;
    this.model.keyNo = chassis.keyNo;
    this.model.motorNo =chassis.motorNo;
    this.showChassisDropdown = false;
    this.showChassisNotFound = false;
  }
  addVehicle() {
    const vehicleData = {
      chassisNo: this.model.chassisNo,
      itemCode: this.model.itemCode,
      modelName: this.model.modelName,
      colour: this.model.colour,
      mfgYear: this.model.mfgYear,
      keyNo: this.model.keyNo,
      batteryMake: this.model.batteryMake,
      batteryCapacity: this.model.batteryCapacity,
      batteryNo: this.model.batteryNo,
      charger: this.model.charger,
      convertor: this.model.convertor,
      controller: this.model.controller,
      fameII: this.model.fameII,
      rate: this.model.rate,
      margin:this.model.margin ||0,
      total: this.model.rate + (this.model.margin || 0),
      motorNo:this.model.motorNo
      
    };
    if (this.editIndex >= 0) {
      this.vehicleList[this.editIndex] = vehicleData;
      this.editIndex = -1;
    } else {
      this.vehicleList.push(vehicleData);
    }
    this.clearVehicleFields();
  }

  onRefresh() {
    this.clearVehicleFields();
  }
  clearVehicleFields() {
    this.model.chassisNo = '';
    this.model.modelName = '';
    this.model.colour = '';
    this.model.mfgYear = null;
    this.model.keyNo = '';
    this.model.batteryMake = '';
    this.model.batteryCapacity = '';
    this.model.batteryNo = '';
    this.model.charger = '';
    this.model.convertor = '';
    this.model.controller = '';
    this.model.fameII = null;
    this.model.rate = null;
    this.model.margin=null;
  }

  deleteVehicle(index: number) {
    this.vehicleList.splice(index, 1);
  }

  isChassisAdded(chassisNo: string): boolean {
    return this.vehicleList.some(v => v.chassisNo === chassisNo);
  }

  editVehicle(row: any, index: number) {
    this.editIndex = index;
    this.model.chassisNo = row.chassisNo;
    this.model.itemCode = row.itemCode;
    this.model.modelName = row.modelName;
    this.model.colour = row.colour;
    this.model.mfgYear = row.mfgYear;
    this.model.keyNo = row.keyNo;
    this.model.batteryMake = row.batteryMake;
    this.model.batteryCapacity = row.batteryCapacity;
    this.model.batteryNo = row.batteryNo;
    this.model.charger = row.charger;
    this.model.convertor = row.convertor;
    this.model.controller = row.controller;
    this.model.fameII = row.fameII;
    this.model.rate = row.rate;
    this.model.margin=row.margin;
  }

  onSubmit(form: NgForm) {
    this.loader.show();
    if (this.vehicleList.length === 0) {
      this.loader.hide();
      this.toaster.show('Add atleast one vehicle',
        {
          classname: 'bg-warning text-white',
          delay: 5000
        }
      );
      return;
    }
    const dealerCode = this.storageService.getDealerCode();
    const payload = {
      transferNo: this.model.transferNo,
      transferDate: this.model.transferDate,
      issuingLocationCode: this.model.issuingLocation,
      issuingStaffCode: this.model.issuingStaff,
      receivingLocationCode: this.model.receivingLocation,
      receivingStaffCode: this.model.receivingStaff,
      remarks: this.model.remarks,
      dealerCode: dealerCode,
      transferTotal: this.getTransferTotal(),
      vehicleStockTransferDetailsViewModel:
        this.vehicleList.map(x => ({
          chassisNo: x.chassisNo,
          itemCode: x.itemCode,
          itemRate: x.rate,
          itemAmount:x.total,
          margin:x.margin,
          fameII:x.fameII
        }))
    };
    this.vehicleStockTransferService.createStockTransfer(payload).subscribe({
      next: (data) => {
        this.loader.hide();
        this.toaster.show('Successfully added stock transfer', {
          classname: 'bg-success text-white',
          delay: 5000
        },
        );
        this.goToList();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  goToList() {
    this.router.navigate(['/vehicle-stock-transfer']);
  }
  getTransferTotal(): number {
    return this.vehicleList.reduce(
      (total, vehicle) => total + (Number(vehicle.rate) || 0),
      0
    );
  }

  getVehicleStockTransferById(id: number) {
    this.getLocations();
    this.getEmployeesByDesignation();
    this.vehicleStockTransferService.getTransferById(id).subscribe({
      next: (data) => {
          console.log(data);
          
        this.model.transferNo = data.transferNo;
        this.model.transferDate = data.transferDate.split('T')[0];
        this.model.issuingLocation = data.issuingLocationCode;
        this.model.issuingStaff = data.issuingStaffCode;
        this.model.receivingLocation = data.receivingLocationCode;
        this.model.receivingStaff = data.receivingStaffCode;
        this.model.remarks = data.remarks;
        this.filteredIssueEmployeeList = this.getEmployeesForLocation(this.model.issuingLocation);
        this.filteredReceiveEmployeeList = this.getEmployeesForLocation(this.model.receivingLocation);
        this.vehicleList = data.vehicleStockTransferDetailsViewModel
          .map((x: any) => ({
            chassisNo: x.chassisNo,
            itemCode: x.itemCode,
            modelName: x.modelName,
            colour: x.colour,
            mfgYear: x.mfgYear,
            keyNo: x.keyNo,
            batteryMake: x.batteryMake,
            batteryCapacity: x.batteryCapacity,
            batteryNo: x.batteryNo,
            charger: x.charger,
            convertor: x.convertor,
            controller: x.controller,
            fameII: x.fameII,
            rate: x.rate,
            total:x.itemAmount,
            margin:x.margin,
            motorNo:x.motorNo
          }));
      }
    });
  }
  getTotalRate(): number {
  return this.vehicleList.reduce(
    (sum, item) => sum + (Number(item.rate) || 0),
    0
  );
}

getTotalMargin(): number {
  return this.vehicleList.reduce(
    (sum, item) => sum + (Number(item.margin) || 0),
    0
  );
}

getTotalAmount(): number {
  const totalAmount = this.vehicleList.reduce(
    (sum, item) => sum + (Number(item.total) || 0),
    0
  );

  // If total is 0, use Rate + Margin for each item
  if (totalAmount === 0) {
    return this.vehicleList.reduce(
      (sum, item) =>
        sum +
        (Number(item.rate) || 0) +
        (Number(item.margin) || 0),
      0
    );
  }

  return totalAmount;
}
}

