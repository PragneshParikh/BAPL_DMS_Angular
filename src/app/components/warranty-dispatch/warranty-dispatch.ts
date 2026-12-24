import { SearchSelect } from '../../shared/search-select/search-select';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { PrefixService } from '../../core/services/prefix'; 
import { StorageService } from '../../core/services/storage';
import { DispatchMasterService } from '../../core/services/dispatch-master-service';
import { WarrantyDispatchService } from '../../core/services/warranty-dispatch-service';
import { DealerService } from '../../core/services/dealer-service';
import { ActivatedRoute,Router } from '@angular/router';
import { ToastService } from '../../shared/toaster/toast-service'; // import path
@Component({
  selector: 'app-warranty-dispatch',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, SearchSelect],
  templateUrl: './warranty-dispatch.html',
  styleUrls: ['./warranty-dispatch.scss']
})
export class WarrantyDispatch implements OnInit {
  dispatchForm!: FormGroup;
  pendingSlips: any[] = [];
  dispatchThruList: any[] = [];
  dealerList: any[] = [];
  selectedDealerCode: string | null = null;
  isAdminUser = false;
  isViewMode = false;

  constructor(
    private fb: FormBuilder,
    private prefixService: PrefixService,
    private storageService: StorageService,
    private dispatchMasterService: DispatchMasterService,
    private dispatchService: WarrantyDispatchService,
    private dealerService: DealerService,
    private toaster: ToastService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
  const today = new Date().toISOString().split('T')[0];

  this.dispatchForm = this.fb.group({
    slipPrefix: [{ value: '', disabled: true }],
    boxCount: [''],
    dispNo: [''],
    docDate: [today],
    dispatchedThrough: [''],
    contactPerson: [''],
    mobileNumber: [''],
    courierCharges: [''],
    docNo: ['']
  });

  const role = (this.storageService.getRole() || '').toLowerCase();
  this.isAdminUser = role === 'admin' || role === 'superadmin';

  if (this.isAdminUser) {
    this.selectedDealerCode = null;
    this.loadDealers();
  } else {
    this.selectedDealerCode = this.storageService.getDealerCode();
  }

  this.loadDispatchThruOptions();

  // URL madhun id vacha: /warranty-dispatch/20  => view mode
  this.route.paramMap.subscribe(params => {
    const id = Number(params.get('id'));

    if (id) {
      // VIEW MODE
      this.isViewMode = true;
      this.loadDispatchForView(id);
    } else {
      
      this.isViewMode = false;
      this.dispatchForm.enable();
      this.dispatchForm.get('slipPrefix')?.disable();
      this.loadWarrantyDispatchPrefix();
      this.loadPendingSlips();
    }
  });
}

  loadDealers(): void {
    this.dealerService.getDealerDropdown(null).subscribe({
      next: (res: any) => {
        this.dealerList = res?.data || [];
      },
      error: (err) => {
        console.error('Error loading dealers:', err);
      }
    });
  }

  onDealerChange(): void {
    this.loadPendingSlips();
  }

  goToDispatchList(): void {
  this.router.navigate(['/warranty-dispatch-list']);
}

  // loadPendingSlips() {
  //   const dealerCode = this.storageService.getDealerCode();

  //   const filter = {
  //     dealerCode: dealerCode,
  //     includeInactive: false,
  //     pageNumber: 1,
  //     pageSize: 100
  //   };

  //   this.dispatchService.searchWarrantyPackingSlips(filter).subscribe({
  //     next: (res: any) => {
  //       const data = res.items || res.Items || (Array.isArray(res) ? res : []);
        
  //       this.pendingSlips = data.map((item: any) => ({
  //         id: item.id || item.Id,
  //         selected: false,
  //         slipPrefix: item.slipPrefix || item.SlipPrefix || '',
  //         slipNo: item.slipNo || item.SlipNo || '',
  //         slipDate: item.slipDate || item.SlipDate || '',
  //         invoiceNo: item.invoiceNo || item.InvoiceNo || '',
  //         invoiceDate: item.invoiceDate || item.InvoiceDate || '',
  //         expanded: false,
  //         details: null,
  //         loadingDetails: false
  //       }));
  //     },
  //     error: (err) => {
  //       console.error('Error fetching pending slips:', err);
  //     }
  //   });
  // }
  loadPendingSlips() {
  // const dealerCode = this.storageService.getDealerCode();
  
  // if (!dealerCode) {
  //   return;
  // }
 const dealerCode = this.isAdminUser
      ? this.selectedDealerCode
      : this.storageService.getDealerCode();

    if (!this.isAdminUser && !dealerCode) {
      return;
    }

  const filter = {
    dealerCode: dealerCode,
    includeInactive: false,
    onlyPendingDispatch: true,
    pageNumber: 1,
    pageSize: 100
  };

  this.dispatchService.searchWarrantyPackingSlips(filter).subscribe({
    next: (res: any) => {
      const data = res.items || res.Items || (Array.isArray(res) ? res : []);
      this.pendingSlips = data.map((item: any) => ({
        id: item.id || item.Id,
        dealerCode: item.dealerCode || item.DealerCode || '',
        selected: false,
        slipPrefix: item.slipPrefix || item.SlipPrefix || '',
        slipNo: item.slipNo || item.SlipNo || '',
        slipDate: item.slipDate || item.SlipDate || '',
        invoiceNo: item.invoiceNo || item.InvoiceNo || '',
        invoiceDate: item.invoiceDate || item.InvoiceDate || '',
        expanded: false,
        details: null,
        loadingDetails: false
      }));
    },
    error: (err) => {
      console.error('Error fetching pending slips:', err);
    }
  });
}
  
//   loadDispatchForView(id: number): void {
//   this.dispatchService.getWarrantyDispatchById(id).subscribe({
//     next: (res: any) => {
//       const d = res?.data || res;
//       this.dispatchForm.patchValue({
//         slipPrefix: d.slipPrefix ?? d.SlipPrefix,
//         boxCount: d.boxCount ?? d.BoxCount,
//         docNo: d.docNo ?? d.DocNo,
//         docDate: (d.docDate ?? d.DocDate)?.substring(0, 10),
//         dispatchedThrough: d.dispatchedThrough ?? d.DispatchedThrough,
//         contactPerson: d.contactPerson ?? d.ContactPerson,
//         mobileNumber: d.mobileNumber ?? d.MobileNumber,
//         courierCharges: d.courierCharges ?? d.CourierCharges,
//         grNo: d.grNo ?? d.GrNo
//       });

//       const details = d.warrantyDispatchDetails || d.WarrantyDispatchDetails || [];
//       this.pendingSlips = details.map((x: any) => {
//         const s = x.warrantyPackingSlipHeader || x.WarrantyPackingSlipHeader || {};
//         return {
//           id: s.id ?? s.Id ?? x.warrantyPackingSlipHeaderId,
//           selected: true,
//           slipPrefix: s.slipPrefix ?? '',
//           slipNo: s.slipNo ?? '',
//           slipDate: s.slipDate ?? '',
//           invoiceNo: '',
//           invoiceDate: '',
//           expanded: false, details: null, loadingDetails: false
//         };
//       });
//       this.dispatchForm.disable();
//     },
//     error: () => this.toaster.show('Failed to load dispatch.', { classname: 'bg-danger text-white', delay: 3000 })
//   });
// }
loadDispatchForView(id: number): void {
  this.dispatchService.getWarrantyDispatchById(id).subscribe({
    next: (res: any) => {
      const d = res?.data || res;

      this.selectedDealerCode = d.dealerCode ?? null;

      this.dispatchForm.patchValue({
        slipPrefix: d.slipPrefix,
        dispNo: d.dispNo,
        docDate: d.docDate?.substring(0, 10),
        dispatchedThrough: d.dispatchedThrough,
        contactPerson: d.contactPerson,
        mobileNumber: d.mobileNumber,
        courierCharges: d.courierCharges,
        docNo: d.docNo
      });

      this.pendingSlips = (d.slips || []).map((s: any) => ({
        id: s.id,
        dealerCode: s.dealerCode,
        selected: true,
        slipPrefix: s.slipPrefix,
        slipNo: s.slipNo,
        slipDate: s.slipDate,
        invoiceNo: s.invoiceNo,
        invoiceDate: s.invoiceDate,
        expanded: false,
        details: null,
        loadingDetails: false
      }));

      this.dispatchForm.disable();
    },
    error: () => this.toaster.show('Failed to load dispatch.', { classname: 'bg-danger text-white', delay: 3000 })
  });
}


  // loadWarrantyDispatchPrefix() {
  //   this.prefixService.get().subscribe({
  //     next: (res: any) => {
  //       const match = res.find((x: any) => 
  //         x.sequenceName === 'warranty_dispatch' || x.sequenceName === 'Warranty Dispatch'
  //       );
  //       if (match && match.sequenceCode) {
  //         let cleanPrefix = match.sequenceCode.replace(/###/g, ''); 
  //         this.dispatchForm.patchValue({ slipPrefix: cleanPrefix });
  //       }
  //     }
  //   });
  // }

  loadWarrantyDispatchPrefix() {
    this.prefixService.get().subscribe({
      next: (res: any) => {
        const match = res.find((x: any) => 
          x.sequenceName === 'warranty_dispatch' || x.sequenceName === 'Warranty Dispatch'
        );
        if (match) {
         
          if (match.sequenceCode) {
            let cleanPrefix = match.sequenceCode.replace(/###/g, ''); 
            this.dispatchForm.patchValue({ slipPrefix: cleanPrefix });
          }
          if (match.nextNo || match.currentNo || match.runningNo) {
            this.dispatchForm.patchValue({ dispNo: match.nextNo || match.currentNo || match.runningNo });
          }
        }
      }
    });
  }


  loadDispatchThruOptions() {
    this.dispatchMasterService.search('Dispatch Thru Master', '', 1, 100).subscribe({
      next: (res: any) => {
        const data = res.data || res.list || [];
        this.dispatchThruList = data.filter((x: any) => x.isActive === true);
      }
    });
  }

  
  toggleSelectAll(event: any): void {
    const isChecked = event.target.checked;
    if (this.pendingSlips && this.pendingSlips.length > 0) {
      this.pendingSlips.forEach((item: any) => {
        item.selected = isChecked;
      });
    }
  }

  toggleDetails(item: any): void {
    item.expanded = !item.expanded;
    if (item.expanded && !item.details) {
      item.loadingDetails = true;
      this.dispatchService.getPackingSlipById(item.id).subscribe({
        next: (res: any) => {
          item.details = res.data || res;
          item.loadingDetails = false;
        },
        error: (err) => {
          console.error('Error fetching slip details:', err);
          item.loadingDetails = false;
        }
      });
    }
  }

  viewDetails(item: any) {
    console.log('Selected item details:', item);
    this.toggleDetails(item);
  }

  // onSubmit() {
  //   const formData = this.dispatchForm.getRawValue();
  //   const selectedSlips = this.pendingSlips.filter(x => x.selected);
  //   console.log('Form Data:', formData);
  //   console.log('Selected Slips:', selectedSlips);
  // }
// onSubmit() {
 
//   const selectedSlips = this.pendingSlips.filter(x => x.selected);
//   if (selectedSlips.length === 0) {
//     this.toaster.show('Please select at least one packing slip!', { classname: 'bg-warning text-white', delay: 3000 });
//     return;
//   }

 
//   const formData = this.dispatchForm.getRawValue();
//   const dealerCode = this.storageService.getDealerCode();

//   const payload = {
//     dealerCode: dealerCode,
//     slipPrefix: formData.slipPrefix,
//     boxCount: Number(formData.boxCount) || 0,
//     dispNo: Number(formData.dispNo) || 0,
//     docDate: formData.docDate,
//     dispatchedThrough: formData.dispatchedThrough,
//     contactPerson: formData.contactPerson,
//     mobileNumber: formData.mobileNumber,
//     courierCharges: Number(formData.courierCharges) || 0,
//     docNo: formData.docNo,
//     packingSlipIds: selectedSlips.map(s => s.id)
//   };

//   console.log('Sending Payload to API:', payload);

 
//   this.dispatchService.saveWarrantyDispatch(payload).subscribe({
//     next: (res: any) => {
      
//       this.toaster.show('Warranty Dispatch saved successfully!', { classname: 'bg-success text-white', delay: 3000 });
      
//       this.pendingSlips = this.pendingSlips.filter(s => !s.selected);

//       this.dispatchForm.reset();
//       this.loadWarrantyDispatchPrefix();
      
//       const today = new Date().toISOString().split('T')[0];
//       this.dispatchForm.patchValue({ docDate: today });

     
//     },
//     error: (err: any) => {
//       console.error('Save Error:', err);
//       const serverMsg = err?.error?.message || err?.message || 'Error while saving Warranty Dispatch.';
//       // Red Toaster Error
//       this.toaster.show(serverMsg, { classname: 'bg-danger text-white', delay: 5000 });
//     }
//   });
// }

onSubmit() {
  if (this.isViewMode) return;
    const selectedSlips = this.pendingSlips.filter(x => x.selected);
    if (selectedSlips.length === 0) {
      this.toaster.show('Please select at least one packing slip!', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    const distinctDealers = [...new Set(selectedSlips.map(s => s.dealerCode).filter(Boolean))];
    if (this.isAdminUser && distinctDealers.length > 1) {
      this.toaster.show('Please select packing slips of one dealer at a time.', { classname: 'bg-warning text-dark', delay: 4000 });
      return;
    }

    const formData = this.dispatchForm.getRawValue();
    const dealerCode = this.isAdminUser
      ? (distinctDealers[0] || this.storageService.getDealerCode())
      : this.storageService.getDealerCode();

    const payload = {
      dealerCode: dealerCode,
      slipPrefix: formData.slipPrefix,
      boxCount: Number(formData.boxCount) || 0,
      dispNo: Number(formData.dispNo) || 0,
      docDate: formData.docDate,
      dispatchedThrough: formData.dispatchedThrough,
      contactPerson: formData.contactPerson,
      mobileNumber: formData.mobileNumber,
      courierCharges: Number(formData.courierCharges) || 0,
      docNo: formData.docNo,
      packingSlipIds: selectedSlips.map(s => s.id)
    };

    this.dispatchService.saveWarrantyDispatch(payload).subscribe({
      next: () => {
        this.toaster.show('Warranty Dispatch saved successfully!', { classname: 'bg-success text-white', delay: 3000 });
        this.pendingSlips = this.pendingSlips.filter(s => !s.selected);
        this.dispatchForm.reset();
        this.loadWarrantyDispatchPrefix();
        const today = new Date().toISOString().split('T')[0];
        this.dispatchForm.patchValue({ docDate: today });
      },
      error: (err: any) => {
        console.error('Save Error:', err);
        const serverMsg = err?.error?.message || err?.message || 'Error while saving Warranty Dispatch.';
        this.toaster.show(serverMsg, { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  onMobileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = (input.value || '').replace(/\D/g, '').slice(0, 10);
    input.value = digitsOnly;
    this.dispatchForm.get('mobileNumber')?.setValue(digitsOnly, { emitEvent: false });
  }
}