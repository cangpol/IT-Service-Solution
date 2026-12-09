<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class EventModel extends Model
{
    protected $table         = 'ticket_events';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = false;
    protected $allowedFields = ['ticket_id','actor_name','event','detail','created_at'];
}
